import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { EXERCISES, getExerciseVariant, WARMUPS } from "./data/training";
import { ProfileSetup } from "./components/onboarding/ProfileSetup";
import { Nav, TopBar } from "./components/navigation/AppNavigation";
import { Icon } from "./components/ui/Icon";
import { SwipeAlertStack } from "./components/ui/SwipeAlert";
import { PlanGenerationScreen } from "./components/onboarding/PlanGenerationScreen";
import { ExerciseIllustration } from "./features/exercise/components/ExerciseIllustration";
import { FullCueDialog, HistoryDetailDialog, LeaveSessionDialog, SwitchSessionDialog } from "./components/workout/WorkoutDialogs";
import { preloadCriticalAssets } from "./services/assetPreloader";
import { BODY_PARTS, dateKey, estimateSessionMinutes, exercisesForBodyPart, formatElapsedTime, formatHeight, formatPersonName, formatWeight, getGreeting, getMuscleTone, getSuggestedDay, getWeeklyStreak, getWeekNumber, isTimedExercise, KG_TO_LBS, LEVEL_NAMES, matchesBodyPart, parseTargetReps, parseUpperTargetReps, startOfWeek, TRACK_LEVELS } from "./features/dashboard/utils/dashboardUtils";

const ExerciseScene = lazy(() => import("./features/exercise/three/ExerciseScene"));

import { defaultState, formatLogEntryTitle, LEGACY_STORAGE_KEY, loadState, parseImportedState, STORAGE_KEY, STORAGE_VERSION } from "./app/appState";

function formatRestShort(seconds = 90) {
  const safe = Math.max(0, Math.round(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

function applyPlanOverride(exercise, overrides, levels) {
  if (!exercise) return exercise;
  const override = overrides?.[exercise.id];
  const variant = getExerciseVariant(exercise, levels?.[exercise.id]);
  const timed = isTimedExercise({ target: variant.target || exercise.target });
  const setsCount = override?.sets || 3;
  const restSeconds = override?.rest || 90;
  const target = override?.reps
    ? (timed ? `${override.reps} sec` : String(override.reps))
    : variant.target;
  return { ...exercise, variation: variant.variation, target, setsCount, restSeconds, variant };
}

function getSessionPlanIds(sourceState, sessionIndex) {
  const perSession = sourceState?.sessionPlans?.[sessionIndex];
  if (Array.isArray(perSession)) return perSession;
  return Array.isArray(sourceState?.planIds) ? sourceState.planIds : defaultState.planIds;
}

function buildExercisesForIds(ids, overrides, levels) {
  return ids
    .map((id) => EXERCISES.find((exercise) => exercise.id === id))
    .filter(Boolean)
    .map((exercise) => applyPlanOverride(exercise, overrides, levels));
}

function playTimerTone(frequency = 660, duration = 0.09) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
    osc.onended = () => ctx.close().catch(() => {});
  } catch {
    // Ignore audio context restrictions on muted or locked devices.
  }
}

function buildSmoothPath(points) {
  if (!points.length) return "";
  if (points.length === 1) return `M ${points[0][0]} ${points[0][1]}`;
  return points.reduce((path, point, index) => {
    if (index === 0) return `M ${point[0]} ${point[1]}`;
    const previous = points[index - 1];
    const midpoint = (previous[0] + point[0]) / 2;
    return `${path} C ${midpoint} ${previous[1]}, ${midpoint} ${point[1]}, ${point[0]} ${point[1]}`;
  }, "");
}

function ProgressCharts({ log, startedAt, onStartWorkout }) {
  const [showFocusInfo, setShowFocusInfo] = useState(false);
  const [chartMetric, setChartMetric] = useState("sessions");

  useEffect(() => {
    if (!showFocusInfo) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setShowFocusInfo(false);
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [showFocusInfo]);

  const validLog = log.filter((entry) => Number.isFinite(new Date(entry.d).getTime()));
  const hasHistory = validLog.length > 0;
  const totalReps = validLog.reduce((sum, entry) => sum + (Number(entry.reps) || 0), 0);
  const journeyStart = startOfWeek(startedAt || validLog[0]?.d || new Date());
  const currentMonday = startOfWeek(new Date());
  const availableWeeks = Math.max(1, Math.floor((currentMonday - journeyStart) / 604800000) + 1);
  const weekCount = Math.min(6, availableWeeks);
  const chartStart = new Date(currentMonday);
  chartStart.setDate(chartStart.getDate() - (weekCount - 1) * 7);
  const weeks = Array.from({ length: weekCount }, (_, index) => {
    const start = new Date(chartStart);
    start.setDate(start.getDate() + index * 7);
    const end = new Date(start);
    end.setDate(end.getDate() + 7);
    const weekEntries = validLog.filter((entry) => new Date(entry.d) >= start && new Date(entry.d) < end);
    const count = chartMetric === "reps"
      ? weekEntries.reduce((sum, entry) => sum + (Number(entry.reps) || 0), 0)
      : weekEntries.length;
    return { start, count };
  });
  const maxCount = Math.max(1, ...weeks.map((week) => week.count));
  const scaleStep = chartMetric === "reps" ? 10 : 3;
  const scaleMax = Math.max(scaleStep, Math.ceil(maxCount / scaleStep) * scaleStep);
  const chart = { left: 42, right: 344, top: 18, bottom: 142 };
  const xStep = weeks.length > 1 ? (chart.right - chart.left) / (weeks.length - 1) : 0;
  const points = weeks.map((week, index) => [chart.left + index * xStep, chart.bottom - (week.count / scaleMax) * (chart.bottom - chart.top)]);
  const linePath = buildSmoothPath(points);
  const areaPath = points.length ? `${linePath} L ${points[points.length - 1][0]} ${chart.bottom} L ${points[0][0]} ${chart.bottom} Z` : "";
  const muscles = new Map();
  validLog.forEach((entry) => (entry.muscles || []).forEach((muscle) => muscles.set(muscle, (muscles.get(muscle) || 0) + 1)));
  const focus = [...muscles.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const maxFocus = Math.max(1, ...focus.map(([, count]) => count));

  return (
    <>
      <section className={`progress-chart ${!hasHistory ? "progress-chart-empty" : ""}`}>
        <div className="progress-chart-head">
          <div>
            <h2>{chartMetric === "reps" && hasHistory ? "Training volume" : "Workout consistency"}</h2>
            <span>{chartMetric === "reps" && hasHistory ? "Reps per week" : "Sessions per week"}</span>
          </div>
          {hasHistory && (
            <div className="chart-metric-toggle" role="group" aria-label="Chart metric">
              <button type="button" className={chartMetric === "sessions" ? "on" : ""} onClick={() => setChartMetric("sessions")}>Sessions</button>
              <button type="button" className={chartMetric === "reps" ? "on" : ""} onClick={() => setChartMetric("reps")}>Reps</button>
            </div>
          )}
        </div>
        {!hasHistory ? (
          <div className="chart-empty-state"><div className="chart-empty-illustration" aria-hidden="true"><span /><span /><span /></div><strong>Your fitness journey starts here</strong><p>Complete your first workout to see your progress.</p><button type="button" className="chart-start-button" onClick={onStartWorkout}>Start workout →</button></div>
        ) : (
          <svg viewBox="0 0 370 176" role="img" aria-label={`Completed ${chartMetric === "reps" ? "reps" : "workouts"} per week from ${weeks[0].start.toLocaleDateString(undefined, { month: "short", day: "numeric" })} to now`}>
            <defs><linearGradient id="activity-area" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="var(--accent)" stopOpacity=".26" /><stop offset="1" stopColor="var(--accent)" stopOpacity="0" /></linearGradient></defs>
            {[0, 1, 2, 3].map((step) => { const y = chart.bottom - (step / 3) * (chart.bottom - chart.top); const label = Math.round((scaleMax / 3) * step); return <g key={step}><line x1={chart.left} x2={chart.right} y1={y} y2={y} /><text className="chart-y-label" x="3" y={y + 3}>{label}</text></g>; })}
            <path className="progress-chart-area" d={areaPath} />
            <path className="progress-chart-line" d={linePath} />
            {weeks.map((week, index) => { const [x, y] = points[index]; const unit = chartMetric === "reps" ? "rep" : "session"; return <g key={week.start.toISOString()}><circle cx={x} cy={y} r="3.5" /><text x={x} y="166">{week.start.toLocaleDateString(undefined, { month: "short", day: "numeric" })}</text><title>{week.count} {unit}{week.count === 1 ? "" : "s"}</title></g>; })}
          </svg>
        )}
        {hasHistory && (
          <>
            <table className="sr-only">
              <caption>{chartMetric === "reps" ? "Reps per week" : "Workouts per week"}</caption>
              <thead><tr><th>Week</th><th>{chartMetric === "reps" ? "Reps" : "Sessions"}</th></tr></thead>
              <tbody>
                {weeks.map((week) => (
                  <tr key={week.start.toISOString()}>
                    <td>{week.start.toLocaleDateString(undefined, { month: "short", day: "numeric" })}</td>
                    <td>{week.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="chart-caption">
              {chartMetric === "reps"
                ? `${totalReps} total rep${totalReps === 1 ? "" : "s"} logged`
                : `${validLog.length} completed workout${validLog.length === 1 ? "" : "s"} recorded`}
            </div>
          </>
        )}
      </section>
      <section className="muscle-progress">
        <div className="progress-chart-head">
          <div className="progress-chart-title">
            <h2>Training focus</h2>
            <button
              type="button"
              className="chart-info-button"
              aria-label="About training focus"
              aria-expanded={showFocusInfo}
              aria-controls="training-focus-tooltip"
              onClick={() => setShowFocusInfo((value) => !value)}
            >
              <Icon name="info" size={14} />
            </button>
          </div>
          <span>By completed exercises</span>
        </div>
        {showFocusInfo && (
          <>
            <div
              className="chart-info-backdrop"
              aria-hidden="true"
              onClick={() => setShowFocusInfo(false)}
            />
            <div id="training-focus-tooltip" className="chart-info-tooltip" role="tooltip">
              Training focus reflects logged exercises; it is not a measurement of muscle growth.
            </div>
          </>
        )}
        {focus.length ? focus.map(([muscle, count]) => (
          <div className="focus-progress" key={muscle}>
            <div><span>{muscle}</span><b>{count} session{count === 1 ? "" : "s"}</b></div>
            <i><span style={{ width: `${(count / maxFocus) * 100}%` }} /></i>
          </div>
        )) : (
          <div className="focus-preview" aria-label="Preview of muscle focus bars">
            {[["Chest", 64], ["Back", 46], ["Legs", 32]].map(([muscle, width]) => (
              <div className="focus-progress focus-progress-ghost" key={muscle}>
                <div><span>{muscle}</span><b>0 sessions</b></div>
                <i><span style={{ width: `${width}%` }} /></i>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}


function MobileTrainDashboard({ state, nowMs, log, target, weekNumber, activeSession, planCount, onOpenProfile, onOpenSession, onResumeWorkout, onOpenBodyPart, onManagePlan }) {
  const firstDay = startOfWeek(new Date());
  const todayIndex = (new Date().getDay() + 6) % 7;
  const [selectedDay, setSelectedDay] = useState(todayIndex);
  const [showYearSummary, setShowYearSummary] = useState(false);
  const weekEntries = log.filter((entry) => new Date(entry.d) >= firstDay);
  const plannedWeekEntries = weekEntries.filter((entry) => entry.kind !== "body-part");
  const currentYear = new Date().getFullYear();
  const yearEntries = log.filter((entry) => new Date(entry.d).getFullYear() === currentYear);
  const scheduledSession = Array.from({ length: target }, (_, index) => index)
    .find((index) => getSuggestedDay(index, target) === selectedDay);
  const selectedDate = new Date(firstDay);
  selectedDate.setDate(firstDay.getDate() + selectedDay);
  const dayEntries = weekEntries.filter((entry) => dateKey(entry.d) === dateKey(selectedDate));
  const scheduledLog = scheduledSession === undefined
    ? null
    : plannedWeekEntries.find((entry) => entry.session === scheduledSession) || null;
  const scheduledToday = Array.from({ length: target }, (_, index) => index)
    .find((index) => getSuggestedDay(index, target) === todayIndex);
  const todayComplete = weekEntries.some((entry) => dateKey(entry.d) === dateKey(new Date()));
  const activeSetsCount = Object.values(state.sets || {}).filter((val) => Number(val) > 0).length;
  const hasActiveWorkout = Boolean(state.start || activeSetsCount > 0);
  const workoutElapsed = state.start ? Math.max(0, Math.floor(((nowMs || Date.now()) - state.start) / 1000)) : 0;
  const streakWeeks = getWeeklyStreak(log);
  const weeklySets = weekEntries.reduce((total, entry) => total + (entry.sets || 0), 0);
  const mix = BODY_PARTS.map((part) => ({
    ...part,
    count: weekEntries.filter((entry) => (entry.muscles || []).some((muscle) => matchesBodyPart(part, muscle))).length,
  }));
  const mixTotal = mix.reduce((total, part) => total + part.count, 0);
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(firstDay);
    date.setDate(firstDay.getDate() + index);
    const key = dateKey(date);
    return {
      date,
      key,
      index,
      completed: weekEntries.some((entry) => dateKey(entry.d) === key),
      planned: Array.from({ length: target }, (_, session) => session).some((session) => getSuggestedDay(session, target) === index),
    };
  });

  return (
    <main className="app-shell ios-tab-enter">
      <TopBar
        profile={state.profile}
        onOpenProfile={onOpenProfile}
        subtitle={getGreeting(state.profile?.name)}
        rightSlot={!hasActiveWorkout && scheduledToday !== undefined && !todayComplete ? (
          <button type="button" className="mobile-reminder-pill" onClick={() => onOpenSession(scheduledToday)}>
            Session {scheduledToday + 1} today
          </button>
        ) : null}
      />

      <div className="mobile-dashboard">
        {hasActiveWorkout && (
          <section className="mobile-resume-card" aria-label="Active workout">
            <div>
              <span>Workout in progress</span>
              <strong>
                {state.mobileBodyPartName || `Session ${(state.mobileSessionIndex ?? activeSession) + 1}`}
                {state.start ? ` · ${formatElapsedTime(workoutElapsed)}` : ""}
                {` · ${activeSetsCount} set${activeSetsCount === 1 ? "" : "s"}`}
              </strong>
            </div>
            <button type="button" className="primary" onClick={onResumeWorkout}>Resume</button>
          </section>
        )}

      <section className="mobile-week-card" aria-label="Weekly training summary">
        <div className="mobile-week-stats">
          <div><span>Week {weekNumber}</span><strong>{plannedWeekEntries.length}<small> / {target} sessions</small></strong></div>
          <div><span>Sets</span><strong>{weeklySets}</strong></div>
          <div><span>Streak</span><strong>{streakWeeks}<small> wk{streakWeeks === 1 ? "" : "s"}</small></strong></div>
        </div>
        <div className="mobile-week-days" aria-label="Select a training day">
          {days.map(({ date, key, index, completed, planned }) => (
            <button type="button" key={key} className={`mobile-week-day ${selectedDay === index ? "selected" : ""} ${index === todayIndex ? "today" : ""} ${completed ? "completed" : ""} ${planned ? "planned" : ""}`}
              aria-pressed={selectedDay === index}
              aria-current={index === todayIndex ? "date" : undefined}
              aria-label={`${date.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}${planned ? ", scheduled session" : ""}${completed ? ", workout complete" : ""}`}
              onClick={() => setSelectedDay(index)}>
              <span>{date.toLocaleDateString(undefined, { weekday: "narrow" })}</span>
              <b>{date.getDate()}</b>
              <i aria-hidden="true" />
            </button>
          ))}
        </div>
        <div className="mobile-muscle-mix">
          <div className="mobile-section-heading"><h2>Muscle mix</h2><span>{mixTotal ? "This week" : "No sessions yet"}</span></div>
          {mixTotal > 0 ? (
            <div
              className="mobile-muscle-progress"
              role="img"
              aria-label={`This week's muscle mix: ${mix.filter((part) => part.count > 0).map((part) => `${part.name} ${Math.round((part.count / mixTotal) * 100)}%`).join(", ")}`}
            >
              <div className="mobile-muscle-track" aria-hidden="true">
                {mix.map((part) => {
                  const percentage = Math.round((part.count / mixTotal) * 100);
                  return <i key={part.name} data-tone={part.name.toLowerCase()} style={{ width: `${percentage}%` }} />;
                })}
              </div>
              <div className="mobile-muscle-legend" aria-hidden="true">
                {mix.map((part) => {
                  const percentage = Math.round((part.count / mixTotal) * 100);
                  return <span key={part.name}><i data-tone={part.name.toLowerCase()} />{part.name} <b>{percentage}%</b></span>;
                })}
              </div>
            </div>
          ) : (
            <div className="mobile-empty-mix">
              <p>{yearEntries.length ? `${yearEntries.length} workout${yearEntries.length === 1 ? "" : "s"} completed this year.` : "Complete your first workout to unlock your weekly muscle mix."}</p>
              {yearEntries.length > 0 && (
                <>
                  <button type="button" className="mobile-year-summary-toggle" aria-expanded={showYearSummary} onClick={() => setShowYearSummary((value) => !value)}>
                    {showYearSummary ? "Hide yearly activity" : "View this year's activity"} <Icon name="right" size={14} />
                  </button>
                  {showYearSummary && <div className="mobile-year-summary" aria-label="This year's workout summary"><strong>{yearEntries.length}</strong><span>workout{yearEntries.length === 1 ? "" : "s"} completed in {currentYear}</span></div>}
                </>
              )}
            </div>
          )}
        </div>
      </section>

      <section className="mobile-week-plan">
        <div className="mobile-section-heading">
          <h2>Weekly plan</h2>
          <button type="button" className="mobile-manage-button" onClick={onManagePlan}>Manage <Icon name="right" size={16} /></button>
        </div>
        {dayEntries.length > 0 ? (
          <div className="mobile-session-preview completed">
            <span>
              {dayEntries.map((entry) => formatLogEntryTitle(entry)).join(" · ")} · {selectedDate.toLocaleDateString(undefined, { weekday: "long" })}
            </span>
            <strong>{dayEntries.length > 1 ? `${dayEntries.length} workouts complete` : "Workout complete"}</strong>
          </div>
        ) : scheduledSession === undefined ? (
          <div className="mobile-rest-day"><span>{selectedDate.toLocaleDateString(undefined, { weekday: "long" })}</span><strong>Rest day</strong><p>Choose a scheduled day to see its exercises.</p></div>
        ) : scheduledLog ? (
          <div className="mobile-session-preview completed">
            <span>Session {scheduledSession + 1} · {selectedDate.toLocaleDateString(undefined, { weekday: "long" })}</span>
            <strong>Workout complete</strong>
          </div>
        ) : hasActiveWorkout ? (
          <button
            type="button"
            className="mobile-session-preview scheduled"
            onClick={() => (!state.mobileBodyPartName && activeSession === scheduledSession ? onResumeWorkout() : onOpenSession(scheduledSession))}
          >
            <span>Session {scheduledSession + 1} · {selectedDate.toLocaleDateString(undefined, { weekday: "long" })}</span>
            <strong>{!state.mobileBodyPartName && activeSession === scheduledSession ? "Resume workout" : "Switch session"} <small>{planCount} exercises</small></strong>
          </button>
        ) : (
          <button type="button" className="mobile-session-preview" onClick={() => onOpenSession(scheduledSession)}>
            <span>Session {scheduledSession + 1} · {selectedDate.toLocaleDateString(undefined, { weekday: "long" })}</span>
            <strong>Choose exercises <Icon name="right" size={18} /></strong>
          </button>
        )}
      </section>

      <section className="mobile-body-parts">
        <div className="mobile-section-heading"><h2>Body parts</h2></div>
        <div className="mobile-body-part-list">
          {BODY_PARTS.map((part) => {
            const exercises = exercisesForBodyPart(part);
            const sessions = log.filter((entry) => (entry.muscles || []).some((muscle) => matchesBodyPart(part, muscle))).length;
            return (
              <button type="button" className="mobile-body-part" key={part.name} onClick={() => onOpenBodyPart(part)}>
                <span><strong><i aria-hidden="true" data-tone={part.name.toLowerCase()} />{part.name}</strong><small>{sessions} {sessions === 1 ? "session" : "sessions"} · {exercises.length} exercises</small></span>
                <Icon name="right" size={16} />
              </button>
            );
          })}
        </div>
      </section>
      </div>
    </main>
  );
}

function MobileSessionExercises({ title, subtitle, exercises, sets, warmup, onChangeWarmup, onBack, onOpenExercise, onFinish }) {
  const tone = BODY_PARTS.find((part) => part.name === title)?.name.toLowerCase();
  const [warmupOpen, setWarmupOpen] = useState(false);
  const [warmupRunning, setWarmupRunning] = useState(false);
  const warmupDone = warmup?.done || {};
  const warmupSeconds = typeof warmup?.seconds === "number" ? warmup.seconds : 150;
  const warmupSkipped = Boolean(warmup?.skipped);
  const warmupCount = WARMUPS.filter((_, index) => warmupDone[index]).length;
  const loggedSetsCount = Object.values(sets || {}).filter((val) => Number(val) > 0).length;
  const isExerciseComplete = (exercise) => {
    const count = exercise.setsCount || 3;
    return Array.from({ length: count }, (_, idx) => idx).every((idx) => Boolean(sets?.[`${exercise.id}-${idx}`]));
  };
  const nextExercise = exercises.find((exercise) => !isExerciseComplete(exercise)) || null;

  useEffect(() => {
    if (!warmupRunning) return undefined;
    const id = window.setInterval(() => {
      onChangeWarmup((current) => {
        const prevSeconds = typeof current?.seconds === "number" ? current.seconds : 150;
        if (prevSeconds <= 1) {
          setWarmupRunning(false);
          return { ...current, seconds: 0 };
        }
        return { ...current, seconds: prevSeconds - 1 };
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [warmupRunning, onChangeWarmup]);

  const warmupFinished = warmupSkipped || warmupSeconds === 0 || warmupCount === WARMUPS.length;
  const warmupSubtitle = warmupSkipped
    ? "Skipped"
    : warmupSeconds === 0 || warmupCount === WARMUPS.length
      ? "Complete"
      : `${formatElapsedTime(warmupSeconds)} · ${warmupCount}/${WARMUPS.length} steps`;

  return (
    <main className="mobile-flow-shell">
      <header className="mobile-flow-header">
        <button type="button" className="mobile-back-button" aria-label="Back to Train" onClick={onBack}><Icon name="left" size={22} /></button>
        <div><span>{subtitle}</span><h1>{title}</h1></div>
      </header>
      <section className={`mobile-warmup-card ${warmupFinished ? "done" : ""}`} aria-label="Warm-up checklist">
        <div className="mobile-warmup-head">
          <button type="button" className="mobile-warmup-toggle" aria-expanded={warmupOpen} onClick={() => setWarmupOpen((value) => !value)}>
            <div>
              <strong>Warm-up</strong>
              <span>{warmupSubtitle}</span>
            </div>
            <Icon name="down" size={16} />
          </button>
          <div className="mobile-warmup-actions">
            {!warmupSkipped && warmupSeconds > 0 && (
              <button type="button" onClick={() => setWarmupRunning((value) => !value)}>
                {warmupRunning ? "Pause" : "Timer"}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (warmupSkipped || warmupSeconds === 0) {
                  setWarmupRunning(false);
                  onChangeWarmup((current) => ({ ...current, skipped: false, seconds: 150 }));
                } else {
                  setWarmupRunning(false);
                  onChangeWarmup((current) => ({ ...current, skipped: true }));
                  setWarmupOpen(false);
                }
              }}
            >
              {warmupSkipped || warmupSeconds === 0 ? "Reset" : "Skip"}
            </button>
          </div>
        </div>
        {warmupOpen && (
          <div className="mobile-warmup-steps">
            {WARMUPS.map((item, index) => {
              const checked = !!warmupDone[index];
              return (
                <button
                  type="button"
                  key={item}
                  className={`mobile-warmup-step ${checked ? "done" : ""}`}
                  aria-pressed={checked}
                  onClick={() => onChangeWarmup((current) => ({
                    ...current,
                    done: { ...(current?.done || {}), [index]: !current?.done?.[index] },
                  }))}
                >
                  <i>{checked ? <Icon name="check" size={12} /> : index + 1}</i>
                  <span>{item}</span>
                </button>
              );
            })}
          </div>
        )}
      </section>
      <div className="mobile-exercise-list" aria-label={`${title} exercises`}>
        {exercises.length ? exercises.map((exercise) => {
          const totalSets = exercise.setsCount || 3;
          const doneCount = Array.from({ length: totalSets }, (_, idx) => idx).filter((idx) => sets?.[`${exercise.id}-${idx}`]).length;
          return (
            <button type="button" className={`mobile-exercise-item ${doneCount === totalSets ? "completed" : ""}`} key={exercise.id} onClick={() => onOpenExercise(exercise.id)}>
              <span><strong>{tone && <i aria-hidden="true" data-tone={tone} />}{exercise.name}</strong><small>{exercise.variation} · {exercise.target}{doneCount ? ` · ${doneCount}/${totalSets} sets` : ""}</small></span>
              <Icon name={doneCount === totalSets ? "check" : "right"} size={18} />
            </button>
          );
        }) : <p className="mobile-flow-copy">No exercises in your plan yet.</p>}
      </div>
      <div className="mobile-flow-footer">
        {loggedSetsCount === 0 ? (
          exercises.length > 0 ? (
            <>
              <button type="button" className="primary full" onClick={() => onOpenExercise(exercises[0].id)}>
                Start workout →
              </button>
              <button type="button" className="mobile-flow-secondary-link" onClick={onFinish}>
                Cancel workout
              </button>
            </>
          ) : (
            <button type="button" className="primary full" onClick={onFinish}>
              Cancel workout
            </button>
          )
        ) : nextExercise ? (
          <>
            <button type="button" className="primary full" onClick={() => onOpenExercise(nextExercise.id)}>
              Continue: {nextExercise.name} →
            </button>
            <button type="button" className="mobile-flow-secondary-link" onClick={onFinish}>
              Finish workout ({loggedSetsCount} set{loggedSetsCount === 1 ? "" : "s"})
            </button>
          </>
        ) : (
          <button type="button" className="primary full" onClick={onFinish}>
            Finish workout ({loggedSetsCount} set{loggedSetsCount === 1 ? "" : "s"})
          </button>
        )}
      </div>
    </main>
  );
}

function CircularTimer({ remaining, total, label, meta, size = 216, clockLarge = false, actions }) {
  const safeTotal = Math.max(1, total || 1);
  const clampedRemaining = Math.max(0, Math.min(safeTotal, remaining));
  const strokeWidth = 10;
  const radius = (size - strokeWidth) / 2 - 4;
  const circumference = 2 * Math.PI * radius;
  const progress = clampedRemaining / safeTotal;
  const dashOffset = circumference * (1 - progress);

  return (
    <div className={`circular-timer ${clockLarge ? "large" : ""}`}>
      <div className="circular-timer-ring" style={{ width: size, height: size }}>
        <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden="true">
          <circle
            className="circular-timer-track"
            cx={size / 2}
            cy={size / 2}
            r={radius}
            strokeWidth={strokeWidth}
            fill="none"
          />
          <circle
            className="circular-timer-progress"
            cx={size / 2}
            cy={size / 2}
            r={radius}
            strokeWidth={strokeWidth}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        </svg>
        <div className="circular-timer-readout">
          <strong>{formatElapsedTime(remaining)}</strong>
          <span>{label}</span>
        </div>
      </div>
      {meta && <div className="circular-timer-meta">{meta}</div>}
      {actions && <div className="circular-timer-actions">{actions}</div>}
    </div>
  );
}

function MobileExercisePlayer({
  exercise,
  exerciseNumber,
  totalExercises,
  sessionLoggedSets,
  sessionTotalSets,
  lastTimeSets,
  theme,
  running,
  elapsed,
  restSeconds,
  restTotalSeconds,
  restActiveForThis,
  setIndex,
  sets,
  effortRating,
  nextExercise,
  backLabel,
  navDirection,
  undoToast,
  onBack,
  onExitSession,
  onNextExercise,
  onFinishWorkout,
  onToggleTimer,
  onResetTimer,
  onCompleteSet,
  onUndoLastSet,
  onRateEffort,
  onChangeLevel,
  onAdjustRest,
  onSkipRest,
}) {
  const totalSets = exercise.setsCount || 3;
  const restDuration = Math.max(15, restTotalSeconds || exercise.restSeconds || 90);
  const setSlots = Array.from({ length: totalSets }, (_, index) => index);
  const completedSets = setSlots.map((index) => sets[`${exercise.id}-${index}`]).filter(Boolean);
  const isComplete = completedSets.length >= totalSets;
  const timed = isTimedExercise(exercise);
  const defaultReps = parseTargetReps(exercise.target);
  const [setReps, setSetReps] = useState(defaultReps);
  const [demoPlaying, setDemoPlaying] = useState(true);
  const [fullCueOpen, setFullCueOpen] = useState(false);
  const [restAnnouncement, setRestAnnouncement] = useState("");
  const toggleTimerRef = useRef(onToggleTimer);
  toggleTimerRef.current = onToggleTimer;
  const lastCueSecondRef = useRef(null);
  const prevRestModeRef = useRef(false);
  const stepAmount = timed ? 5 : 1;
  const holdRemaining = timed ? Math.max(0, setReps - elapsed) : 0;

  useEffect(() => {
    setSetReps(defaultReps);
  }, [exercise.id, setIndex, defaultReps]);

  useEffect(() => {
    setDemoPlaying(true);
    lastCueSecondRef.current = null;
  }, [exercise.id]);

  // Keep phone screen awake while actively training or resting inside the player.
  useEffect(() => {
    let sentinel = null;
    let active = true;
    const acquireWakeLock = async () => {
      try {
        if (!active || !navigator.wakeLock || document.visibilityState !== "visible") return;
        sentinel = await navigator.wakeLock.request("screen");
      } catch {
        // Wake Lock unsupported or denied.
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === "visible") acquireWakeLock();
    };
    acquireWakeLock();
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", handleVisibility);
      sentinel?.release?.().catch(() => {});
    };
  }, []);

  useEffect(() => {
    if (timed && !isComplete && !restActiveForThis && running && holdRemaining === 0) {
      toggleTimerRef.current?.();
    }
  }, [timed, isComplete, restActiveForThis, running, holdRemaining]);

  const isRestPhase = restActiveForThis && (!isComplete || Boolean(nextExercise));
  const mode = isRestPhase ? "rest" : isComplete ? "complete" : "active";
  const restElapsed = Math.max(0, restDuration - restSeconds);
  const restFinished = isRestPhase && restSeconds === 0;

  // Countdown haptic, audio, and screen-reader milestone cues (start, 10s, 3s, 0s).
  useEffect(() => {
    if (mode !== "rest") {
      lastCueSecondRef.current = null;
      prevRestModeRef.current = false;
      setRestAnnouncement("");
      return;
    }
    if (!prevRestModeRef.current) {
      prevRestModeRef.current = true;
      setRestAnnouncement(`Rest timer started, ${formatElapsedTime(restDuration)}`);
    }
    if (lastCueSecondRef.current === restSeconds) return;
    lastCueSecondRef.current = restSeconds;
    if (restSeconds === 10) {
      setRestAnnouncement("10 seconds of rest remaining");
    } else if (restSeconds === 3 || restSeconds === 2 || restSeconds === 1) {
      if (restSeconds === 3) setRestAnnouncement("3 seconds");
      navigator.vibrate?.(35);
      playTimerTone(660, 0.08);
    } else if (restSeconds === 0) {
      setRestAnnouncement("Rest complete. Ready for next set.");
      navigator.vibrate?.([140, 60, 140]);
      playTimerTone(880, 0.18);
    }
  }, [mode, restSeconds, restDuration]);

  const isModelPlaying = mode === "active" && !timed && demoPlaying;
  const has3DModel = exercise.id === "push-ups";
  const lastLoggedSetReps = completedSets[completedSets.length - 1];
  const muscleList = Array.isArray(exercise.muscles) ? exercise.muscles : [];
  const allActivationStats = [
    ...(Array.isArray(exercise.primary) ? exercise.primary : []),
    ...(Array.isArray(exercise.secondary) ? exercise.secondary : []),
    ...(Array.isArray(exercise.stabilizers) ? exercise.stabilizers : []),
  ];
  const fallbackWeights = [45, 28, 17, 10];
  const rawShares = muscleList.map((muscle, index) => {
    const stat = allActivationStats[index];
    const raw = Number(stat?.activation) || fallbackWeights[index] || 10;
    return { muscle, tone: getMuscleTone(muscle), raw };
  });
  const totalRaw = rawShares.reduce((sum, item) => sum + item.raw, 0) || 100;
  const muscleShares = rawShares.map((item, index) => {
    const pct = Math.max(4, Math.round((item.raw / totalRaw) * 100));
    return { ...item, pct, index };
  });
  if (muscleShares.length > 0) {
    const sumPct = muscleShares.reduce((sum, item) => sum + item.pct, 0);
    muscleShares[0].pct = Math.max(4, muscleShares[0].pct + (100 - sumPct));
  }
  const workingMusclesPanel = (
    <div className="mobile-muscle-live-card">
      <div className="mobile-muscle-live-head">
        <div>
          <strong>Working muscles</strong>
          {exercise.variation && <span>{exercise.variation}</span>}
        </div>
        <button type="button" className="mobile-full-cue-btn" onClick={() => setFullCueOpen(true)}>
          Full cue
        </button>
      </div>
      {muscleShares.length > 0 && (
        <>
          <div
            className="mobile-muscle-focus-bar"
            role="img"
            aria-label={`Muscle focus: ${muscleShares.map((item) => `${item.muscle} ${item.pct}%`).join(", ")}`}
          >
            {muscleShares.map((item) => (
              <i key={item.muscle} data-tone={item.tone} style={{ width: `${item.pct}%` }} aria-hidden="true" />
            ))}
          </div>
          <div className="mobile-muscle-tags">
            {muscleShares.map((item) => (
              <span key={item.muscle} className="mobile-muscle-tag">
                <i aria-hidden="true" data-tone={item.tone} />
                <span>{item.muscle}</span>
                <b>{item.pct}%</b>
              </span>
            ))}
          </div>
        </>
      )}
    </div>
  );
  const headerSubtitle = mode === "rest"
    ? (isComplete ? "Rest complete" : `Rest after Set ${completedSets.length}/${totalSets}`)
    : isComplete
      ? `${totalSets}/${totalSets} complete`
      : `Set ${setIndex + 1}/${totalSets}`;
  const sessionProgressPct = sessionTotalSets > 0 ? Math.min(100, (sessionLoggedSets / sessionTotalSets) * 100) : 0;

  return (
    <main className="mobile-player-shell">
      <header className="mobile-player-topbar">
        <button type="button" className="mobile-back-button" aria-label={backLabel || "Back"} onClick={onBack}>
          <Icon name="left" size={22} />
        </button>
        <div className="mobile-player-title-wrap">
          <h1>{exercise.name}</h1>
          <span>{headerSubtitle}</span>
        </div>
        <button type="button" className="mobile-exit-btn" aria-label="End or pause workout" onClick={onExitSession}>
          <Icon name="close" size={18} />
        </button>
      </header>

      <div className="mobile-session-progress-row">
        <div
          className="mobile-session-progress-track"
          role="progressbar"
          aria-label="Session progress"
          aria-valuemin={0}
          aria-valuemax={Math.max(1, sessionTotalSets)}
          aria-valuenow={sessionLoggedSets}
        >
          <span style={{ width: `${sessionProgressPct}%` }} />
        </div>
        <small>{sessionLoggedSets} of {sessionTotalSets} sets</small>
      </div>

      <div className="mobile-set-pills" style={{ "--set-cols": Math.min(totalSets, 6) }}>
        {setSlots.map((index) => {
          const logged = sets[`${exercise.id}-${index}`];
          const isNextDuringRest = mode === "rest" && !isComplete && index === setIndex;
          const isActive = mode === "active" && index === setIndex;
          return (
            <div
              key={index}
              className={`mobile-set-pill ${logged ? "done" : isActive ? "current" : isNextDuringRest ? "upnext" : ""}`}
            >
              <span>Set {index + 1}</span>
              <strong>
                {logged ? `✓ ${logged}` : isActive ? "● Active" : isNextDuringRest ? "Up next" : "○ Pending"}
              </strong>
            </div>
          );
        })}
      </div>

      <div className={`mobile-player-workspace ios-step-${navDirection || "forward"}`} key={exercise.id}>
        <div className="mobile-player-stage-slot">
          {mode === "rest" ? (
            <section className="mobile-rest-open" aria-label="Rest timer">
              <span className="sr-only" aria-live="polite">{restAnnouncement}</span>
              <CircularTimer
                remaining={restSeconds}
                total={restDuration}
                size={212}
                clockLarge
                label={restFinished ? "READY" : "REST"}
                meta={`Total ${formatElapsedTime(restDuration)} · Elapsed ${formatElapsedTime(restElapsed)}`}
                actions={(
                  <div className="mobile-rest-text-actions">
                    <button type="button" onClick={() => onAdjustRest(-15)}>−15s</button>
                    <button type="button" onClick={() => onAdjustRest(15)}>+15s</button>
                  </div>
                )}
              />
              <div className="mobile-rest-next-meta">
                <strong>
                  {isComplete && nextExercise
                    ? `Next: ${nextExercise.name} · ${isTimedExercise(nextExercise) ? nextExercise.target : `${nextExercise.target} reps`}`
                    : `Next: Set ${setIndex + 1} · ${exercise.target} ${timed ? "" : "reps"}`.trim()}
                </strong>
                {lastLoggedSetReps ? (
                  <span>Last set: {lastLoggedSetReps} {timed ? "sec" : "reps"}</span>
                ) : null}
              </div>
            </section>
          ) : mode === "complete" ? (
            <section className="mobile-complete-open" aria-label={`${exercise.name} complete`}>
              <div className="mobile-center-badge" aria-hidden="true"><Icon name="check" size={20} /></div>
              <span className="mobile-center-eyebrow">Exercise {exerciseNumber} of {totalExercises} complete</span>
              <h2>{exercise.name}</h2>
              <div className="mobile-effort-block" role="group" aria-label="How hard did this feel?">
                <span>Effort rating</span>
                <div className="mobile-effort-pills">
                  {["Easy", "Good", "Hard"].map((rating) => (
                    <button
                      type="button"
                      key={rating}
                      aria-pressed={effortRating === rating}
                      className={effortRating === rating ? "on" : undefined}
                      onClick={() => onRateEffort(exercise.id, rating)}
                    >
                      {rating}
                    </button>
                  ))}
                </div>
              </div>
              {nextExercise ? (
                <div className="mobile-upnext-card">
                  <span className="mobile-upnext-label">Up next</span>
                  <div className="mobile-upnext-row">
                    <strong>{nextExercise.name}</strong>
                    <small>{isTimedExercise(nextExercise) ? nextExercise.target : `${nextExercise.target} reps`}</small>
                  </div>
                </div>
              ) : (
                <p className="mobile-rest-ready">All exercises for this session are logged.</p>
              )}
            </section>
          ) : timed ? (
            <section className="mobile-timed-open" aria-label={`${exercise.name} hold timer`}>
              <CircularTimer
                remaining={holdRemaining}
                total={Math.max(1, setReps)}
                size={204}
                clockLarge
                label={holdRemaining === 0 ? "DONE" : running ? "HOLDING" : "HOLD"}
                actions={(
                  <>
                    <button type="button" onClick={onToggleTimer}>{running ? "Pause" : "Start"}</button>
                    <button type="button" onClick={onResetTimer}>Reset</button>
                  </>
                )}
              />
              {workingMusclesPanel}
            </section>
          ) : (
            <div className="mobile-active-stage-col">
              <div className="mobile-player-stage" onClick={() => setDemoPlaying((value) => !value)}>
                {has3DModel ? (
                  <div className="stage">
                    <Suspense fallback={<div className="stage-loading"><ExerciseIllustration exercise={exercise} playing={false} /></div>}>
                      <ExerciseScene exercise={exercise.name} muscles={exercise.muscles} theme={theme} playing={isModelPlaying} autoRotate={isModelPlaying} slow={false} speed={1} loop musclesVisible cameraView="front" />
                    </Suspense>
                  </div>
                ) : (
                  <ExerciseIllustration exercise={exercise} playing={isModelPlaying} />
                )}
                <button
                  type="button"
                  className="mobile-stage-demo-pill"
                  aria-label={isModelPlaying ? "Pause animation" : "Play animation"}
                  onClick={(event) => {
                    event.stopPropagation();
                    setDemoPlaying((value) => !value);
                  }}
                >
                  <Icon name={isModelPlaying ? "pause" : "play"} size={18} />
                </button>
              </div>
              {workingMusclesPanel}
            </div>
          )}
        </div>

        <footer className="mobile-player-dock">

          {mode === "active" && (
            <div className="mobile-active-context-line">
              <span>{lastTimeSets?.length ? `Last time: ${lastTimeSets.join(" · ")}` : `First session`}</span>
              <strong>Target: {exercise.target}</strong>
            </div>
          )}

          {mode === "active" ? (
            <div className="mobile-dock-row">
              <div className="mobile-rep-stepper" role="group" aria-label={timed ? "Seconds held" : "Repetitions completed"}>
                <button type="button" aria-label={`Decrease ${timed ? "seconds" : "reps"}`} onClick={() => setSetReps((value) => Math.max(1, value - stepAmount))}>−</button>
                <strong>{setReps} <small>{timed ? "sec" : "reps"}</small></strong>
                <button type="button" aria-label={`Increase ${timed ? "seconds" : "reps"}`} onClick={() => setSetReps((value) => Math.min(300, value + stepAmount))}>+</button>
              </div>
              <button
                type="button"
                className="primary mobile-dock-cta"
                onClick={() => {
                  navigator.vibrate?.(20);
                  onCompleteSet(setReps);
                }}
              >
                Log set
              </button>
            </div>
          ) : (
            <div className="mobile-dock-row">
              {isComplete ? (
                <button
                  type="button"
                  className={`primary full mobile-dock-cta ${restFinished ? "flash" : ""}`}
                  onClick={nextExercise ? () => onNextExercise(nextExercise.id) : onFinishWorkout}
                >
                  {nextExercise ? `Next: ${nextExercise.name} →` : "Finish workout"}
                </button>
              ) : (
                <button
                  type="button"
                  className={`primary full mobile-dock-cta ${restFinished ? "flash" : ""}`}
                  onClick={onSkipRest}
                >
                  {restFinished ? `Start set ${setIndex + 1}` : "Skip rest"}
                </button>
              )}
            </div>
          )}
        </footer>
      </div>

      <FullCueDialog
        open={fullCueOpen}
        exercise={exercise}
        variant={exercise.variant}
        onClose={() => setFullCueOpen(false)}
        onChangeLevel={(nextLevel) => onChangeLevel?.(exercise.id, nextLevel)}
      />
      {undoToast && (
        <div className="mobile-top-toast" role="status" aria-live="polite">
          <Icon name="check" size={15} />
          <span>{undoToast.label}</span>
          <button type="button" onClick={onUndoLastSet}>Undo</button>
        </div>
      )}
    </main>
  );
}

function MobileWorkoutSummary({ summary, currentTrack, onUpgradeTrack, onApplyExerciseProgression, onDone, onViewProgress }) {
  const trackIndex = TRACK_LEVELS.indexOf(currentTrack);
  const nextTrack = trackIndex >= 0 && trackIndex < TRACK_LEVELS.length - 1 ? TRACK_LEVELS[trackIndex + 1] : null;
  const [upgradedTrack, setUpgradedTrack] = useState(null);
  const [acceptedSuggestions, setAcceptedSuggestions] = useState({});

  return (
    <main className="mobile-flow-shell mobile-summary-shell">
      <div className="mobile-summary-hero">
        <span className="mobile-summary-badge" aria-hidden="true"><Icon name="check" size={28} /></span>
        <span>{summary.workoutLabel || `Session ${summary.sessionNumber}`} complete</span>
        <h1>Nice work!</h1>
        <p>Your workout is saved to your progress log.</p>
      </div>
      <section className="progress-stats" aria-label="Session summary">
        <article className="progress-stat-card"><span>Sets</span><b>{summary.sets}</b></article>
        <article className="progress-stat-card"><span>Reps</span><b>{summary.reps}</b></article>
        <article className="progress-stat-card"><span>Total time</span><b>{summary.durationSeconds ? formatElapsedTime(summary.durationSeconds) : "00:00"}</b></article>
      </section>
      {summary.prs?.length > 0 && (
        <section className="card">
          <div className="mobile-section-heading"><h2>New PRs</h2><span>Personal bests</span></div>
          <div className="mobile-plan-muscles mt-3">
            {summary.prs.map((pr) => <span key={pr}>{pr}</span>)}
          </div>
        </section>
      )}
      {summary.muscles.length > 0 && (
        <section className="card">
          <div className="mobile-section-heading"><h2>Muscles trained</h2><span>{summary.streak > 0 ? `${summary.streak}-week streak` : "1-week streak"}</span></div>
          <div className="mobile-plan-muscles mt-3">
            {summary.muscles.map((muscle) => <span key={muscle}>{muscle}</span>)}
          </div>
        </section>
      )}
      {summary.progressionSuggestions?.length > 0 && (
        <section className="card mobile-progression-card">
          <div className="mobile-section-heading"><h2>Ready to level up</h2><span>Hit top reps</span></div>
          <div className="mobile-progression-list">
            {summary.progressionSuggestions.map((item) => {
              const applied = acceptedSuggestions[item.exerciseId];
              return (
                <div className="mobile-progression-row" key={item.exerciseId}>
                  <div>
                    <strong>{item.name}</strong>
                    <small>Next session: {item.nextVariation} ({item.nextTarget})</small>
                  </div>
                  <button
                    type="button"
                    className={applied ? "secondary" : "primary"}
                    disabled={applied}
                    onClick={() => {
                      onApplyExerciseProgression(item.exerciseId, item.nextLevel);
                      setAcceptedSuggestions((prev) => ({ ...prev, [item.exerciseId]: true }));
                    }}
                  >
                    {applied ? "Updated" : "Accept"}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}
      {(upgradedTrack || (summary.canAdvance && nextTrack)) && (
        <section className="card mobile-progression-card">
          <div className="mobile-section-heading">
            <h2>Track upgrade ready</h2>
            <span>{upgradedTrack ? LEVEL_NAMES[upgradedTrack] : `${LEVEL_NAMES[currentTrack]} → ${LEVEL_NAMES[nextTrack]}`}</span>
          </div>
          {!upgradedTrack && <p className="muted mt-2 mb-3">You hit the top target reps across every set. Step up to {LEVEL_NAMES[nextTrack]}?</p>}
          {upgradedTrack ? (
            <span className="chip session-complete"><Icon name="check" size={14} />Upgraded to {LEVEL_NAMES[upgradedTrack]}</span>
          ) : (
            <button type="button" className="primary full" onClick={() => { const targetTrack = nextTrack; onUpgradeTrack(targetTrack); setUpgradedTrack(targetTrack); }}>
              Step up to {LEVEL_NAMES[nextTrack]}
            </button>
          )}
        </section>
      )}
      <div className="mobile-flow-footer mobile-summary-actions">
        <button type="button" className="primary full" onClick={onDone}>Done</button>
        <button type="button" className="secondary full" onClick={onViewProgress}>View progress</button>
      </div>
    </main>
  );
}

function useBottomSheetDrag(dialogRef, onDismiss) {
  const dragState = useRef(null);
  const justDragged = useRef(false);
  const [expanded, setExpanded] = useState(false);
  const [dragStyle, setDragStyle] = useState(null);

  const resetSheet = useCallback(() => {
    setExpanded(false);
    setDragStyle(null);
    dragState.current = null;
  }, []);

  const handleDragStart = (event) => {
    if (event.target.closest("button, input, select, .mobile-dialog-close")) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    const rect = dialog.getBoundingClientRect();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    dragState.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      lastY: event.clientY,
      lastTime: performance.now(),
      baseHeight: rect.height,
      moved: false,
    };
  };

  const handleDragMove = (event) => {
    const drag = dragState.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dy = event.clientY - drag.startY;
    if (!drag.moved && Math.abs(dy) < 6) return;
    drag.moved = true;
    drag.lastY = event.clientY;
    drag.lastTime = performance.now();

    const viewportH = window.innerHeight || 800;
    if (dy < 0) {
      const nextHeight = Math.min(viewportH, drag.baseHeight - dy);
      const radiusRatio = Math.max(0, 1 - (nextHeight - drag.baseHeight) / Math.max(1, viewportH - drag.baseHeight));
      setDragStyle({
        height: `${nextHeight}px`,
        maxHeight: `${viewportH}px`,
        borderRadius: `${Math.round(24 * radiusRatio)}px ${Math.round(24 * radiusRatio)}px 0 0`,
        transition: "none",
      });
      return;
    }

    if (expanded) {
      const collapsedTarget = Math.round(viewportH * 0.75);
      if (drag.baseHeight - dy >= collapsedTarget) {
        const nextHeight = drag.baseHeight - dy;
        setDragStyle({
          height: `${nextHeight}px`,
          maxHeight: `${nextHeight}px`,
          transition: "none",
        });
      } else {
        const extraDown = dy - (drag.baseHeight - collapsedTarget);
        setDragStyle({
          height: `${collapsedTarget}px`,
          maxHeight: `${collapsedTarget}px`,
          transform: `translateY(${Math.max(0, extraDown)}px)`,
          transition: "none",
        });
      }
      return;
    }

    setDragStyle({
      transform: `translateY(${Math.max(0, dy)}px)`,
      transition: "none",
    });
  };

  const handleDragEnd = (event) => {
    const drag = dragState.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    dragState.current = null;
    if (!drag.moved) return;

    justDragged.current = true;
    window.setTimeout(() => { justDragged.current = false; }, 100);
    const dy = event.clientY - drag.startY;
    const elapsed = Math.max(16, performance.now() - drag.lastTime);
    const velocity = (event.clientY - drag.lastY) / elapsed;
    setDragStyle(null);

    if (dy < -45 || velocity < -0.45) {
      setExpanded(true);
      return;
    }
    if (expanded) {
      if (dy > 200 || velocity > 0.7) onDismiss();
      else if (dy > 45 || velocity > 0.3) setExpanded(false);
      return;
    }
    if (dy > 90 || velocity > 0.45) {
      onDismiss();
    }
  };

  const handleDragCancel = (event) => {
    if (!dragState.current) return;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    dragState.current = null;
    setDragStyle(null);
  };

  const toggleExpand = () => {
    if (justDragged.current) {
      justDragged.current = false;
      return;
    }
    setExpanded((value) => !value);
  };

  return {
    expanded,
    dragStyle,
    resetSheet,
    handleDragStart,
    handleDragMove,
    handleDragEnd,
    handleDragCancel,
    toggleExpand,
  };
}

const PICKER_FILTERS = ["All", "Chest", "Back", "Legs", "Core", "Arms"];

function ExercisePickerDialog({ open, sessionNumber, planIds, onClose, onAddExercise }) {
  const dialogRef = useRef(null);
  const [query, setQuery] = useState("");
  const [muscleFilter, setMuscleFilter] = useState("All");
  const handleCloseRef = useRef(null);
  const sheet = useBottomSheetDrag(dialogRef, () => handleCloseRef.current?.());

  const handleClose = () => {
    setQuery("");
    setMuscleFilter("All");
    sheet.resetSheet();
    onClose();
  };
  handleCloseRef.current = handleClose;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  if (!open) return null;

  const selectedSet = new Set(planIds);
  const activePart = muscleFilter === "All" ? null : BODY_PARTS.find((part) => part.name === muscleFilter);
  const normalizedQuery = query.trim().toLowerCase();
  const filteredExercises = EXERCISES.filter((exercise) => {
    if (activePart && !exercise.muscles.some((muscle) => matchesBodyPart(activePart, muscle))) {
      return false;
    }
    if (!normalizedQuery) return true;
    return (
      exercise.name.toLowerCase().includes(normalizedQuery)
      || exercise.variation.toLowerCase().includes(normalizedQuery)
      || exercise.muscles.some((muscle) => muscle.toLowerCase().includes(normalizedQuery))
    );
  });

  return (
    <dialog
      className={`mobile-profile-dialog mobile-picker-dialog ${sheet.expanded ? "expanded" : ""}`}
      ref={dialogRef}
      style={sheet.dragStyle || undefined}
      aria-labelledby="exercise-picker-title"
      onCancel={(event) => { event.preventDefault(); handleClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) handleClose(); }}
    >
      <div
        className="mobile-profile-sheet-top mobile-picker-top"
        onPointerDown={sheet.handleDragStart}
        onPointerMove={sheet.handleDragMove}
        onPointerUp={sheet.handleDragEnd}
        onPointerCancel={sheet.handleDragCancel}
      >
        <button
          type="button"
          className="mobile-sheet-handle-button"
          aria-label={sheet.expanded ? "Collapse exercise picker" : "Expand exercise picker to full screen"}
          onClick={sheet.toggleExpand}
        >
          <span className="mobile-sheet-handle" aria-hidden="true" />
        </button>
        <div className="mobile-picker-heading">
          <div>
            <h2 id="exercise-picker-title">Add exercise</h2>
            <span>Session {sessionNumber} · {planIds.length} in plan</span>
          </div>
          <button type="button" className="mobile-dialog-close" aria-label="Close exercise picker" onClick={handleClose}>
            <Icon name="close" size={18} />
          </button>
        </div>
        <label className="mobile-picker-search" aria-label="Search exercises">
          <Icon name="search" size={16} />
          <input
            type="search"
            value={query}
            placeholder="Search exercises or muscles..."
            onChange={(event) => setQuery(event.target.value)}
          />
          {query && (
            <button type="button" className="mobile-picker-clear" aria-label="Clear search" onClick={() => setQuery("")}>
              <Icon name="close" size={14} />
            </button>
          )}
        </label>
        <div className="mobile-picker-filters" role="group" aria-label="Filter by muscle group">
          {PICKER_FILTERS.map((filter) => (
            <button
              type="button"
              key={filter}
              aria-pressed={muscleFilter === filter}
              className={`mobile-picker-filter-pill ${muscleFilter === filter ? "on" : ""}`}
              onClick={() => setMuscleFilter(filter)}
            >
              {filter}
            </button>
          ))}
        </div>
      </div>

      <div className="mobile-profile-sheet-body mobile-picker-list">
        {filteredExercises.length ? filteredExercises.map((exercise) => {
          const added = selectedSet.has(exercise.id);
          return (
            <div className={`mobile-picker-row ${added ? "added" : ""}`} key={exercise.id}>
              <div>
                <strong>{exercise.name}</strong>
                <small>{exercise.variation} · {isTimedExercise(exercise) ? exercise.target : `${exercise.target} reps`}</small>
                <span>{exercise.muscles.slice(0, 3).join(" · ")}</span>
              </div>
              <button
                type="button"
                className={`mobile-picker-add-btn ${added ? "added" : ""}`}
                aria-label={added ? `${exercise.name} already in Session ${sessionNumber}` : `Add ${exercise.name} to Session ${sessionNumber}`}
                disabled={added}
                onClick={() => {
                  onAddExercise(exercise);
                  handleClose();
                }}
              >
                <Icon name={added ? "check" : "plus"} size={16} />
              </button>
            </div>
          );
        }) : (
          <p className="mobile-picker-empty">No exercises match "{query.trim()}".</p>
        )}
      </div>
    </dialog>
  );
}

function MobilePlan({ state, target, currentWeekLogs, activeSession, hasActiveWorkout, activeWorkoutLabel, onOpenProfile, onStartSession, onResumeWorkout, onChangeSessionPlan, onUpdateOverride, onChangeLevel, onUpgradeTrack }) {
  const [selectedSession, setSelectedSession] = useState(activeSession);
  const [sessionMenuOpen, setSessionMenuOpen] = useState(false);
  const [expandedExercise, setExpandedExercise] = useState(null);
  const [editingExercise, setEditingExercise] = useState(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [recentAddedId, setRecentAddedId] = useState(null);
  const [planToast, setPlanToast] = useState(null);
  const dropdownRef = useRef(null);
  const rowRefs = useRef({});
  const feedbackTimerRef = useRef(null);

  useEffect(() => {
    if (selectedSession >= target) setSelectedSession(0);
  }, [selectedSession, target]);

  useEffect(() => {
    if (!sessionMenuOpen) return undefined;
    const handleOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setSessionMenuOpen(false);
      }
    };
    const handleKey = (event) => {
      if (event.key === "Escape") setSessionMenuOpen(false);
    };
    document.addEventListener("pointerdown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("pointerdown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [sessionMenuOpen]);

  const planIds = getSessionPlanIds(state, selectedSession);
  const planExercises = buildExercisesForIds(planIds, state.planOverrides, state.exerciseLevels);
  const estimatedMinutes = estimateSessionMinutes(planExercises);
  const isViewingActiveWorkout = Boolean(hasActiveWorkout && !state.mobileBodyPartName && state.mobileSessionIndex === selectedSession);
  const activeSetsCount = Object.values(state.sets || {}).filter((val) => Number(val) > 0).length;
  const plannedWeekLogs = currentWeekLogs.filter((entry) => entry.kind !== "body-part");
  const sessionWeekLogs = plannedWeekLogs.filter((entry) => entry.session === selectedSession);
  const completedExercises = new Set([
    ...sessionWeekLogs.flatMap((entry) => entry.exercises || []),
    ...(isViewingActiveWorkout
      ? planExercises
        .filter((exercise) => {
          const totalSets = exercise.setsCount || 3;
          return Array.from({ length: totalSets }, (_, idx) => idx).every((idx) => Number(state.sets?.[`${exercise.id}-${idx}`]) > 0);
        })
        .map((exercise) => exercise.id)
      : []),
  ]);
  const completedCount = planExercises.filter((item) => completedExercises.has(item.id)).length;
  const hasLoggedProgress = completedCount > 0 || (isViewingActiveWorkout && activeSetsCount > 0);
  const trackIndex = TRACK_LEVELS.indexOf(state.track);
  const nextTrack = trackIndex >= 0 && trackIndex < TRACK_LEVELS.length - 1 ? TRACK_LEVELS[trackIndex + 1] : null;
  const showPlanToast = (toast, duration = 2800) => {
    setPlanToast(toast);
    if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = window.setTimeout(() => {
      setRecentAddedId(null);
      setPlanToast(null);
    }, duration);
  };
  const swapExercise = (index) => {
    const replacement = EXERCISES.find((item) => !planIds.includes(item.id));
    if (!replacement) return;
    onChangeSessionPlan(selectedSession, planIds.map((id, itemIndex) => itemIndex === index ? replacement.id : id));
  };
  const removeExercise = (index) => {
    const removedId = planIds[index];
    const removedExercise = EXERCISES.find((item) => item.id === removedId);
    const snapshotIds = [...planIds];
    const snapshotSession = selectedSession;
    if (expandedExercise === removedId) setExpandedExercise(null);
    if (editingExercise === removedId) setEditingExercise(null);
    onChangeSessionPlan(selectedSession, planIds.filter((_, itemIndex) => itemIndex !== index));
    showPlanToast({
      message: `Removed "${removedExercise?.name || "exercise"}"`,
      onUndo: () => {
        onChangeSessionPlan(snapshotSession, snapshotIds);
        setPlanToast(null);
      },
    }, 5000);
  };
  const addExerciseToPlan = (exercise) => {
    if (!exercise || planIds.includes(exercise.id)) return;
    onChangeSessionPlan(selectedSession, [...planIds, exercise.id]);
    setRecentAddedId(exercise.id);
    showPlanToast({ message: `Added "${exercise.name}" to Session ${selectedSession + 1}` }, 2600);
    window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        rowRefs.current[exercise.id]?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 60);
    });
  };
  useEffect(() => () => {
    if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
  }, []);
  const moveExercise = (index, direction) => {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= planIds.length) return;
    const next = [...planIds];
    [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
    onChangeSessionPlan(selectedSession, next);
  };

  return (
    <main className="app-shell ios-tab-enter">
      <TopBar
        profile={state.profile}
        onOpenProfile={onOpenProfile}
        subtitle={`${LEVEL_NAMES[state.track]} routine`}
      />
      <div className="mobile-plan-stack">
      <section className="mobile-plan-summary card">
        <div className="mobile-plan-summary-head">
          <div className="mobile-session-dropdown" ref={dropdownRef}>
            <span className="muted">This week&apos;s workout</span>
            <button
              type="button"
              className="mobile-session-dropdown-trigger"
              aria-haspopup="listbox"
              aria-expanded={sessionMenuOpen}
              onClick={() => setSessionMenuOpen((value) => !value)}
            >
              <span>Session {selectedSession + 1}</span>
              {plannedWeekLogs.some((entry) => entry.session === selectedSession) && (
                <Icon name="check" size={14} />
              )}
              <Icon name="down" size={16} />
            </button>
            {sessionMenuOpen && (
              <div className="mobile-session-dropdown-menu" role="listbox" aria-label="Choose weekly session">
                {Array.from({ length: target }, (_, index) => {
                  const sessionDone = plannedWeekLogs.some((entry) => entry.session === index);
                  const isRunning = Boolean(hasActiveWorkout && !state.mobileBodyPartName && state.mobileSessionIndex === index);
                  const active = selectedSession === index;
                  const count = getSessionPlanIds(state, index).length;
                  return (
                    <button
                      type="button"
                      role="option"
                      aria-selected={active}
                      key={index}
                      className={`mobile-session-option ${active ? "on" : ""}`}
                      onClick={() => {
                        setSelectedSession(index);
                        setSessionMenuOpen(false);
                        setExpandedExercise(null);
                        setEditingExercise(null);
                      }}
                    >
                      <span>
                        <strong>Session {index + 1}</strong>
                        <small>{count} exercise{count === 1 ? "" : "s"}{isRunning ? " · In progress" : ""}</small>
                      </span>
                      {sessionDone ? <Icon name="check" size={15} /> : active ? <i className="mobile-session-dot" aria-hidden="true" /> : null}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          <span className="chip">{plannedWeekLogs.length >= target ? "Weekly goal met" : `Week: ${plannedWeekLogs.length}/${target}`}</span>
        </div>
        <div className="mobile-plan-progress" role="progressbar" aria-label="Workout plan progress" aria-valuemin="0" aria-valuemax={Math.max(1, planExercises.length)} aria-valuenow={completedCount}><span style={{ width: `${planExercises.length ? (completedCount / planExercises.length) * 100 : 0}%` }} /></div>
        <div className="mobile-plan-progress-label">
          <span>{completedCount} of {planExercises.length} exercises complete</span>
          <span>{planExercises.length ? `About ${estimatedMinutes} min` : "0 min"}</span>
        </div>
        {hasActiveWorkout && !isViewingActiveWorkout && (
          <p className="mobile-plan-active-note">{activeWorkoutLabel} is currently in progress.</p>
        )}
        <button
          type="button"
          className="primary full"
          onClick={() => {
            if (!planExercises.length) { setPickerOpen(true); return; }
            if (isViewingActiveWorkout) { onResumeWorkout(); return; }
            onStartSession(selectedSession);
          }}
        >
          {!planExercises.length
            ? "Add exercises"
            : isViewingActiveWorkout
              ? `Resume Session ${selectedSession + 1}`
              : hasActiveWorkout
                ? `Start Session ${selectedSession + 1}`
                : (hasLoggedProgress ? "Continue workout" : "Start workout")}
        </button>
      </section>
      {state.progressionReady && nextTrack && (
        <section className="card mobile-progression-card">
          <div className="mobile-section-heading"><h2>Ready for {LEVEL_NAMES[nextTrack]}</h2><span>{LEVEL_NAMES[state.track]} → {LEVEL_NAMES[nextTrack]}</span></div>
          <p className="muted mt-2 mb-3">You hit all target reps in your last session. Step up to harder variations whenever you're ready.</p>
          <button type="button" className="primary full" onClick={() => onUpgradeTrack(nextTrack)}>Upgrade to {LEVEL_NAMES[nextTrack]}</button>
        </section>
      )}
      <section className="mobile-plan-exercises card">
        <div className="mobile-section-heading"><div><h2>Exercises</h2><span>Tap an exercise for details</span></div><button type="button" className="mobile-add-pill" onClick={() => setPickerOpen(true)}><Icon name="plus" size={14} /><span>Add</span></button></div>
        <div className="mobile-plan-exercise-list">
          {!planExercises.length && (
            <p className="mobile-plan-empty">No exercises in Session {selectedSession + 1} yet. Tap Add above to build it.</p>
          )}
          {planExercises.map((exercise, index) => {
            const complete = completedExercises.has(exercise.id);
            const open = expandedExercise === exercise.id;
            const editing = editingExercise === exercise.id;
            const highlighted = recentAddedId === exercise.id;
            const timed = isTimedExercise(exercise);
            const setsCount = exercise.setsCount || 3;
            const repsValue = parseTargetReps(exercise.target);
            const restSeconds = exercise.restSeconds || 90;
            const repStep = timed ? 5 : 1;
            const updateVolume = (patch) => onUpdateOverride(exercise.id, {
              sets: setsCount,
              reps: repsValue,
              rest: restSeconds,
              ...patch,
            });
            return <article ref={(el) => { rowRefs.current[exercise.id] = el; }} className={`mobile-plan-exercise ${complete ? "completed" : ""} ${highlighted ? "newly-added" : ""}`} key={exercise.id}>
              <button type="button" className="mobile-plan-exercise-trigger" aria-expanded={open} onClick={() => {
                setExpandedExercise(open ? null : exercise.id);
                if (open && editing) setEditingExercise(null);
              }}>
                <span className="mobile-plan-exercise-index">{complete ? <Icon name="check" size={14} /> : index + 1}</span>
                <span><strong>{exercise.name}</strong><small>{timed ? `${setsCount} × ${exercise.target}` : `${setsCount} × ${exercise.target} reps`} · Rest {formatRestShort(restSeconds)}</small></span>
                <Icon name="down" size={17} />
              </button>
              {open && (
                <div className="mobile-plan-exercise-details">
                  <p>{exercise.description}</p>
                  <p className="mobile-plan-muscles-line">{exercise.muscles.join(" · ")}</p>
                  {editing && (
                    <div className="mobile-plan-editor" role="group" aria-label={`Customize ${exercise.name} volume`}>
                      <div className="mobile-plan-editor-row">
                        <span>Sets</span>
                        <div className="mobile-plan-editor-stepper">
                          <button type="button" aria-label="Decrease sets" disabled={setsCount <= 1} onClick={() => updateVolume({ sets: Math.max(1, setsCount - 1) })}>−</button>
                          <strong>{setsCount}</strong>
                          <button type="button" aria-label="Increase sets" disabled={setsCount >= 6} onClick={() => updateVolume({ sets: Math.min(6, setsCount + 1) })}>+</button>
                        </div>
                      </div>
                      <div className="mobile-plan-editor-row">
                        <span>{timed ? "Hold" : "Reps"}</span>
                        <div className="mobile-plan-editor-stepper">
                          <button type="button" aria-label={`Decrease ${timed ? "hold seconds" : "reps"}`} disabled={repsValue <= repStep} onClick={() => updateVolume({ reps: Math.max(repStep, repsValue - repStep) })}>−</button>
                          <strong>{timed ? `${repsValue} sec` : repsValue}</strong>
                          <button type="button" aria-label={`Increase ${timed ? "hold seconds" : "reps"}`} disabled={repsValue >= 300} onClick={() => updateVolume({ reps: Math.min(300, repsValue + repStep) })}>+</button>
                        </div>
                      </div>
                      <div className="mobile-plan-editor-row">
                        <span>Rest</span>
                        <div className="mobile-plan-editor-stepper">
                          <button type="button" aria-label="Decrease rest" disabled={restSeconds <= 30} onClick={() => updateVolume({ rest: Math.max(30, restSeconds - 15) })}>−</button>
                          <strong>{formatRestShort(restSeconds)}</strong>
                          <button type="button" aria-label="Increase rest" disabled={restSeconds >= 300} onClick={() => updateVolume({ rest: Math.min(300, restSeconds + 15) })}>+</button>
                        </div>
                      </div>
                    </div>
                  )}
                  <div className="mobile-plan-actions">
                    <button type="button" className={editing ? "on" : undefined} aria-expanded={editing} onClick={() => setEditingExercise(editing ? null : exercise.id)}>
                      {editing ? "Done" : "Edit"}
                    </button>
                    {exercise.variant?.hasEasier && (
                      <button type="button" onClick={() => onChangeLevel?.(exercise.id, exercise.variant.level - 1)}>
                        Easier
                      </button>
                    )}
                    {exercise.variant?.hasHarder && (
                      <button type="button" onClick={() => onChangeLevel?.(exercise.id, exercise.variant.level + 1)}>
                        Harder
                      </button>
                    )}
                    <button type="button" onClick={() => swapExercise(index)} disabled={planExercises.length >= EXERCISES.length}>Swap</button>
                    <button type="button" aria-label={`Move ${exercise.name} up`} onClick={() => moveExercise(index, -1)} disabled={index === 0}>↑</button>
                    <button type="button" aria-label={`Move ${exercise.name} down`} onClick={() => moveExercise(index, 1)} disabled={index === planExercises.length - 1}>↓</button>
                    <button type="button" className="mobile-plan-remove" onClick={() => removeExercise(index)}>
                      <Icon name="trash" size={13} />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>
              )}
            </article>;
          })}
        </div>
      </section>
      </div>
      <ExercisePickerDialog
        open={pickerOpen}
        sessionNumber={selectedSession + 1}
        planIds={planIds}
        onClose={() => setPickerOpen(false)}
        onAddExercise={addExerciseToPlan}
      />
      {planToast && (
        <div className="mobile-plan-toast" role="status" aria-live="polite">
          <Icon name="check" size={15} />
          <span>{planToast.message}</span>
          {planToast.onUndo && (
            <button type="button" onClick={planToast.onUndo}>Undo</button>
          )}
        </div>
      )}
    </main>
  );
}

function MobileProfileDialog({ open, profile, theme, storageError, onChangeTheme, onExportData, onImportData, onClose, onEdit, onLogout }) {
  const dialogRef = useRef(null);
  const importInputRef = useRef(null);
  const [confirmingLogout, setConfirmingLogout] = useState(false);
  const [dataFeedback, setDataFeedback] = useState(null);
  const closeDialogRef = useRef(null);
  const sheet = useBottomSheetDrag(dialogRef, () => closeDialogRef.current?.());

  const closeDialog = () => {
    setConfirmingLogout(false);
    setDataFeedback(null);
    sheet.resetSheet();
    onClose();
  };
  closeDialogRef.current = closeDialog;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, [open, confirmingLogout]);

  useEffect(() => {
    if (!open) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  if (!open) return null;

  if (confirmingLogout) {
    return (
      <dialog className="mobile-profile-dialog mobile-logout-dialog" ref={dialogRef} aria-labelledby="logout-title"
        onCancel={(event) => { event.preventDefault(); closeDialog(); }}
        onClick={(event) => { if (event.target === event.currentTarget) closeDialog(); }}>
        <div className="mobile-profile-card mobile-logout-confirm">
          <span className="mobile-dialog-mark mobile-dialog-mark-danger" aria-hidden="true">!</span>
          <h2 id="logout-title">Delete your data?</h2>
          <p>Logging out will permanently delete your profile, workouts, and progress stored on this device. This cannot be undone.</p>
          <button type="button" className="secondary full" onClick={() => setConfirmingLogout(false)}>Keep my data</button>
          <button type="button" className="mobile-danger-button full" onClick={() => { setConfirmingLogout(false); onLogout(); }}>Delete data &amp; log out</button>
        </div>
      </dialog>
    );
  }

  const initials = profile?.name?.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  const profileSubtitle = [
    profile?.age ? `${profile.age} yrs` : null,
    profile?.frequency ? `${profile.frequency} days/week` : null,
  ].filter(Boolean).join(" · ") || "Personal profile";

  const bodyStats = [
    ["Height", formatHeight(profile?.height, profile?.heightUnit)],
    ["Weight", formatWeight(profile?.weight, profile?.weightUnit)],
    ["Goal", formatWeight(profile?.goalW, profile?.weightUnit)],
  ];

  return (
    <dialog
      className={`mobile-profile-dialog ${sheet.expanded ? "expanded" : ""}`}
      ref={dialogRef}
      style={sheet.dragStyle || undefined}
      aria-labelledby="profile-title"
      onCancel={(event) => { event.preventDefault(); closeDialog(); }}
      onClick={(event) => { if (event.target === event.currentTarget) closeDialog(); }}
    >
      <div
        className="mobile-profile-sheet-top"
        onPointerDown={sheet.handleDragStart}
        onPointerMove={sheet.handleDragMove}
        onPointerUp={sheet.handleDragEnd}
        onPointerCancel={sheet.handleDragCancel}
      >
        <button
          type="button"
          className="mobile-sheet-handle-button"
          aria-label={sheet.expanded ? "Collapse profile sheet" : "Expand profile sheet to full screen"}
          onClick={sheet.toggleExpand}
        >
          <span className="mobile-sheet-handle" aria-hidden="true" />
        </button>
        <div className="mobile-profile-heading">
          <span className="mobile-dialog-mark mobile-dialog-monogram" aria-hidden="true">{initials || <Icon name="user" size={20} />}</span>
          <div className="mobile-profile-title-group">
            <h2 id="profile-title">{profile?.name || "Profile"}</h2>
            <span>{profileSubtitle}</span>
          </div>
          <button type="button" className="mobile-dialog-close" aria-label="Close profile" onClick={closeDialog}><Icon name="close" size={18} /></button>
        </div>
      </div>
      <div className="mobile-profile-sheet-body">
        <div className="mobile-profile-stats" aria-label="Body stats">
          {bodyStats.map(([label, value]) => (
            <article className="mobile-profile-stat" key={label}>
              <span>{label}</span>
              <b>{value}</b>
            </article>
          ))}
        </div>
        <div className="mobile-profile-appearance">
          <span>Appearance</span>
          <div className="theme-segmented" role="group" aria-label="Appearance">
            {[["system", "System"], ["light", "Light"], ["dark", "Dark"]].map(([value, label]) => (
              <button type="button" key={value} aria-pressed={theme === value} className={theme === value ? "on" : ""} onClick={() => onChangeTheme(value)}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="mobile-profile-actions">
          <button type="button" className="primary full" onClick={onEdit}>Edit profile</button>
          <div className="mobile-profile-data-row">
            <button
              type="button"
              className="secondary full"
              onClick={() => {
                onExportData?.();
                setDataFeedback({ type: "ok", text: "Backup downloaded." });
              }}
            >
              Export data
            </button>
            <button
              type="button"
              className="secondary full"
              onClick={() => importInputRef.current?.click()}
            >
              Import data
            </button>
            <input
              ref={importInputRef}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              aria-label="Import HTF backup file"
              onChange={async (event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                try {
                  const text = await file.text();
                  const result = onImportData?.(text);
                  if (result?.error) setDataFeedback({ type: "error", text: result.error });
                  else setDataFeedback({ type: "ok", text: "Backup restored." });
                } catch {
                  setDataFeedback({ type: "error", text: "Could not read selected file." });
                }
              }}
            />
          </div>
          {dataFeedback && (
            <p className="mobile-profile-data-note" role={dataFeedback.type === "error" ? "alert" : "status"}>
              {dataFeedback.text}
            </p>
          )}
          <a className="secondary full mobile-legal-link" href="/legal.html" target="_blank" rel="noopener noreferrer">
            Privacy &amp; terms
          </a>
          <p className="mobile-profile-data-note">
            {storageError || "Saved locally on this device"}
          </p>
          <button type="button" className="mobile-logout-text" onClick={() => setConfirmingLogout(true)}>Log out</button>
        </div>
      </div>
    </dialog>
  );
}

function MobileProfileEdit({ profile, onBack, onSave }) {
  const initialHeightUnit = profile?.heightUnit === "ft / in" ? "ft / in" : "cm";
  const initialWeightUnit = profile?.weightUnit === "lbs" ? "lbs" : "kg";
  const cmToFeetInches = (cm) => {
    const totalInches = Math.round((Number(cm) || 175) / 2.54);
    return { feet: String(Math.floor(totalInches / 12)), inches: String(totalInches % 12) };
  };
  const initialFeetInches = cmToFeetInches(profile?.height || 175);
  const toDisplayWeight = (kg, unit) => {
    const num = Number(kg);
    if (!Number.isFinite(num)) return "";
    return unit === "lbs" ? String(Math.round(num * KG_TO_LBS * 10) / 10) : String(Math.round(num * 10) / 10);
  };

  const [heightUnit, setHeightUnit] = useState(initialHeightUnit);
  const [weightUnit, setWeightUnit] = useState(initialWeightUnit);
  const [draft, setDraft] = useState({
    name: profile?.name || "",
    age: profile?.age || "",
    heightCm: String(Math.round(Number(profile?.height) || 175)),
    heightFt: initialFeetInches.feet,
    heightIn: initialFeetInches.inches,
    weight: toDisplayWeight(profile?.weight || 70, initialWeightUnit),
    goalW: toDisplayWeight(profile?.goalW || 75, initialWeightUnit),
    frequency: profile?.frequency || 3,
    gender: profile?.gender || "male",
    objective: profile?.objective || "muscle",
  });
  const [alerts, setAlerts] = useState([]);
  const dismissAlert = (id) => setAlerts((value) => value.filter((item) => item.id !== id));
  const setError = (message) => {
    if (!message) {
      setAlerts([]);
      return;
    }
    const id = `${Date.now()}-${Math.random()}`;
    setAlerts((value) => [...value.slice(-2), { id, message }]);
    window.setTimeout(() => dismissAlert(id), 4500);
  };

  const update = (key) => (event) => {
    setError("");
    setDraft((value) => ({ ...value, [key]: event.target.value }));
  };

  const switchHeightUnit = (nextUnit) => {
    if (nextUnit === heightUnit) return;
    setError("");
    if (nextUnit === "ft / in") {
      const converted = cmToFeetInches(draft.heightCm);
      setDraft((value) => ({ ...value, heightFt: converted.feet, heightIn: converted.inches }));
    } else {
      const cm = Math.round(((Number(draft.heightFt) || 0) * 12 + (Number(draft.heightIn) || 0)) * 2.54);
      setDraft((value) => ({ ...value, heightCm: String(Math.min(220, Math.max(120, cm))) }));
    }
    setHeightUnit(nextUnit);
  };

  const switchWeightUnit = (nextUnit) => {
    if (nextUnit === weightUnit) return;
    setError("");
    const convert = (val) => {
      const num = Number(val);
      if (!Number.isFinite(num) || num <= 0) return val;
      const converted = nextUnit === "lbs" ? num * KG_TO_LBS : num / KG_TO_LBS;
      return String(Math.round(converted * 10) / 10);
    };
    setDraft((value) => ({ ...value, weight: convert(value.weight), goalW: convert(value.goalW) }));
    setWeightUnit(nextUnit);
  };

  const save = (event) => {
    event.preventDefault();
    if (!draft.name.trim()) {
      setError("Enter your name.");
      return;
    }
    const ageVal = Number(draft.age);
    if (!Number.isFinite(ageVal) || ageVal < 10 || ageVal > 90) {
      setError("Enter a valid age between 10 and 90.");
      return;
    }
    const heightCm = heightUnit === "ft / in"
      ? Math.round(((Number(draft.heightFt) || 0) * 12 + (Number(draft.heightIn) || 0)) * 2.54)
      : Math.round(Number(draft.heightCm));
    if (!(heightCm >= 120 && heightCm <= 220)) {
      setError("Enter a valid height between 120 cm and 220 cm (3'11\" – 7'3\").");
      return;
    }
    const rawWeight = Number(draft.weight);
    const rawGoalW = Number(draft.goalW);
    const weight = weightUnit === "lbs" ? Math.round((rawWeight / KG_TO_LBS) * 10) / 10 : rawWeight;
    const goalW = weightUnit === "lbs" ? Math.round((rawGoalW / KG_TO_LBS) * 10) / 10 : rawGoalW;
    if (!(weight >= 25 && weight <= 250) || !(goalW >= 25 && goalW <= 250)) {
      setError("Enter a valid weight and goal weight.");
      return;
    }
    if (draft.objective === "fat-loss" && goalW >= weight) {
      setError("Goal weight must be below your current weight for fat loss.");
      return;
    }
    const goal = draft.objective === "fat-loss"
      ? "lose"
      : draft.objective === "muscle"
        ? (goalW < weight ? "recomp" : "gain")
        : goalW > weight ? "gain" : goalW < weight ? "lose" : "maintain";
    onSave({
      ...profile,
      name: formatPersonName(draft.name),
      age: Math.round(ageVal),
      height: heightCm,
      heightUnit,
      weight,
      goalW,
      weightUnit,
      goal,
      frequency: Number(draft.frequency),
      gender: draft.gender,
      objective: draft.objective,
    });
  };

  return (
    <main className="mobile-profile-edit-shell">
      <header className="mobile-flow-header">
        <button type="button" className="mobile-back-button" aria-label="Back to profile" onClick={onBack}><Icon name="left" size={22} /></button>
        <div><span>Your account</span><h1>Edit profile</h1></div>
      </header>
      <form className="mobile-profile-edit-form" onSubmit={save} noValidate>
        <p className="mobile-flow-copy">Update your details in one place.</p>
        <label><span>Name</span><input value={draft.name} onChange={update("name")} autoComplete="name" /></label>
        <div className="mobile-profile-edit-unit-row">
          <span>Height</span>
          <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-1" role="group" aria-label="Height unit">
            {["cm", "ft / in"].map((unit) => (
              <button type="button" key={unit} aria-pressed={heightUnit === unit} className={`min-h-8 rounded-lg px-3 text-xs font-extrabold ${heightUnit === unit ? "bg-[var(--accent)] text-[var(--accent-ink)]" : "bg-transparent text-[var(--muted)]"}`} onClick={() => switchHeightUnit(unit)}>{unit}</button>
            ))}
          </div>
        </div>
        <div className="mobile-profile-edit-grid">
          <label><span>Age</span><input type="number" min="10" max="90" value={draft.age} onChange={update("age")} /></label>
          {heightUnit === "cm" ? (
            <label><span>Height (cm)</span><input type="number" min="120" max="220" value={draft.heightCm} onChange={update("heightCm")} /></label>
          ) : (
            <div className="mobile-height-imperial">
              <label><span>Height (ft)</span><input type="number" min="3" max="7" value={draft.heightFt} onChange={update("heightFt")} /></label>
              <label><span>in</span><input type="number" min="0" max="11" value={draft.heightIn} onChange={update("heightIn")} /></label>
            </div>
          )}
        </div>
        <div className="mobile-profile-edit-unit-row">
          <span>Weight</span>
          <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-1" role="group" aria-label="Weight unit">
            {["kg", "lbs"].map((unit) => (
              <button type="button" key={unit} aria-pressed={weightUnit === unit} className={`min-h-8 rounded-lg px-3 text-xs font-extrabold ${weightUnit === unit ? "bg-[var(--accent)] text-[var(--accent-ink)]" : "bg-transparent text-[var(--muted)]"}`} onClick={() => switchWeightUnit(unit)}>{unit}</button>
            ))}
          </div>
        </div>
        <div className="mobile-profile-edit-grid">
          <label><span>Weight ({weightUnit})</span><input type="number" step="0.1" min={weightUnit === "lbs" ? 55 : 25} max={weightUnit === "lbs" ? 550 : 250} value={draft.weight} onChange={update("weight")} /></label>
          <label><span>Goal weight ({weightUnit})</span><input type="number" step="0.1" min={weightUnit === "lbs" ? 55 : 25} max={weightUnit === "lbs" ? 550 : 250} value={draft.goalW} onChange={update("goalW")} /></label>
        </div>
        <label><span>Training days per week</span><select value={draft.frequency} onChange={update("frequency")}>{[3, 4, 5, 6].map((value) => <option key={value} value={value}>{value} days</option>)}</select></label>
        <label><span>Goal</span><select value={draft.objective} onChange={update("objective")}><option value="muscle">Build muscle</option><option value="fat-loss">Burn fat</option><option value="strength">Get stronger</option><option value="fitness">Improve fitness</option></select></label>
        <div className="mobile-profile-edit-actions"><button type="button" className="secondary full" onClick={onBack}>Cancel</button><button type="submit" className="primary full">Save changes</button></div>
      </form>
      <SwipeAlertStack alerts={alerts} onDismiss={dismissAlert} />
    </main>
  );
}

export default function App() {
  const [state, setState] = useState(loadState);
  const [planGenerating, setPlanGenerating] = useState(false);
  const [resolvedTheme, setResolvedTheme] = useState(() => document.documentElement.dataset.theme || "dark");
  const [setupOpen, setSetupOpen] = useState(() => Boolean(state.profile && !String(state.profile.name || "").trim()));
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [sessionSummary, setSessionSummary] = useState(null);
  const [selectedHistoryEntry, setSelectedHistoryEntry] = useState(null);
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [mobileProfileOpen, setMobileProfileOpen] = useState(false);
  const [mobileProfileEditOpen, setMobileProfileEditOpen] = useState(false);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [pendingSwitchTarget, setPendingSwitchTarget] = useState(null);
  const [storageError, setStorageError] = useState("");
  const [navDirection, setNavDirection] = useState("forward");
  const [undoToast, setUndoToast] = useState(null);
  const undoTimerRef = useRef(null);
  const pageRef = useRef(null);
  const mobileHistoryReady = useRef(false);

  const tab = state.tab || "today";
  const mobileView = state.mobileView || "home";
  const activeSession = Number.isInteger(state.activeSession) ? state.activeSession : 0;
  const mobileSessionIndex = Number.isInteger(state.mobileSessionIndex) ? state.mobileSessionIndex : 0;
  const mobileBodyPart = state.mobileBodyPartName
    ? BODY_PARTS.find((part) => part.name === state.mobileBodyPartName) || null
    : null;
  const mobileExerciseId = state.mobileExerciseId || null;

  const setTab = useCallback((nextTab) => {
    setState((value) => (value.tab === nextTab ? value : { ...value, tab: nextTab }));
  }, []);

  useEffect(() => {
    preloadCriticalAssets().catch(() => {});
  }, []);

  useEffect(() => {
    const currentLocation = window.location.href;
    if (!mobileHistoryReady.current) {
      const baseState = { ...(window.history.state || {}), trackerApp: true, trackerRoot: true, tab: "today", mobileView: "home" };
      window.history.replaceState(baseState, "", currentLocation);
      if (tab !== "today" || mobileView !== "home") {
        window.history.pushState({ trackerApp: true, tab, mobileView }, "", currentLocation);
      }
      mobileHistoryReady.current = true;
    }

    const handleBack = (event) => {
      const nextState = event.state;
      if (!nextState?.trackerApp) return;
      if (nextState.trackerRoot) {
        setState((value) => ({ ...value, tab: "today", mobileView: "home", timerStartedAt: null }));
        setMobileProfileOpen(false);
        return;
      }
      setState((value) => ({
        ...value,
        tab: nextState.tab || "today",
        mobileView: nextState.mobileView || "home",
        timerStartedAt: null,
      }));
      setMobileProfileOpen(false);
    };

    window.addEventListener("popstate", handleBack);
    return () => window.removeEventListener("popstate", handleBack);
  }, []);

  useEffect(() => {
    if (!mobileHistoryReady.current) return;
    const current = window.history.state;
    if (tab === "today" && mobileView === "home") {
      if (current?.trackerRoot) return;
      window.history.replaceState({ trackerApp: true, trackerRoot: true, tab: "today", mobileView: "home" }, "", window.location.href);
      return;
    }
    if (current?.trackerApp && current.tab === tab && current.mobileView === mobileView) return;
    if (current?.trackerApp && current.tab === tab && current.mobileView !== "home" && mobileView !== "home") {
      window.history.replaceState({ trackerApp: true, tab, mobileView }, "", window.location.href);
      return;
    }
    window.history.pushState({ trackerApp: true, tab, mobileView }, "", window.location.href);
  }, [tab, mobileView]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const themeColor = document.querySelector('meta[name="theme-color"]');
    const applyTheme = () => {
      const theme = state.theme === "system" ? (media.matches ? "dark" : "light") : state.theme;
      setResolvedTheme(theme);
      document.documentElement.dataset.theme = theme;
      document.documentElement.style.colorScheme = theme;
      themeColor?.setAttribute("content", theme === "light" ? "#ffffff" : "#000000");
    };
    applyTheme();
    media.addEventListener("change", applyTheme);
    return () => media.removeEventListener("change", applyTheme);
  }, [state.theme]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, _version: STORAGE_VERSION }));
      setStorageError((prev) => (prev ? "" : prev));
    } catch {
      setStorageError("Couldn't save locally — browser storage is full or restricted.");
    }
  }, [state]);

  useEffect(() => {
    if (!state.start && !state.timerStartedAt && !state.restEndsAt) return undefined;
    const syncClock = () => setNowMs(Date.now());
    syncClock();
    const intervalMs = state.timerStartedAt || state.restEndsAt ? 500 : 1000;
    const timer = window.setInterval(syncClock, intervalMs);
    const onResumeVisibility = () => {
      if (document.visibilityState !== "hidden") syncClock();
    };
    window.addEventListener("focus", syncClock);
    document.addEventListener("visibilitychange", onResumeVisibility);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", syncClock);
      document.removeEventListener("visibilitychange", onResumeVisibility);
    };
  }, [state.start, state.timerStartedAt, state.restEndsAt]);

  useEffect(() => {
    const pauseActiveHold = () => {
      setState((value) => {
        if (!value.timerStartedAt) return value;
        const currentEx = value.mobileExerciseId
          ? EXERCISES.find((item) => item.id === value.mobileExerciseId)
          : null;
        if (!isTimedExercise(currentEx)) return value;
        const elapsedNow = (value.timerBase || 0)
          + Math.max(0, Math.floor((Date.now() - value.timerStartedAt) / 1000));
        return { ...value, timerBase: elapsedNow, timerStartedAt: null };
      });
    };
    const handleVisibility = () => {
      if (document.visibilityState === "hidden") pauseActiveHold();
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, []);

  useEffect(() => () => {
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
  }, []);

  useEffect(() => {
    if (pageRef.current) gsap.fromTo(pageRef.current, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.35, ease: "power2.out" });
  }, [tab]);

  const mobileTimerRunning = Boolean(state.timerStartedAt);
  const mobileElapsedSeconds = (state.timerBase || 0)
    + (state.timerStartedAt ? Math.max(0, Math.floor((nowMs - state.timerStartedAt) / 1000)) : 0);
  const restSeconds = state.restEndsAt ? Math.max(0, Math.ceil((state.restEndsAt - nowMs) / 1000)) : 0;

  const sessionTarget = Math.min(6, Math.max(3, Number(state.profile?.frequency) || 3));
  const planWeek = getWeekNumber(state.profile?.planStartedAt || state.log[0]?.d || Date.now());
  const weekStart = startOfWeek(new Date());
  const currentWeekLogs = state.log.filter((entry) => new Date(entry.d) >= weekStart);
  const plannedWeekLogs = currentWeekLogs.filter((entry) => entry.kind !== "body-part");
  const nextOpenSession = Array.from({ length: sessionTarget }, (_, index) => index)
    .find((index) => !plannedWeekLogs.some((entry) => entry.session === index)) ?? 0;
  const historyEntries = [...state.log].sort((a, b) => new Date(b.d) - new Date(a.d));
  const planExercises = buildExercisesForIds(
    getSessionPlanIds(state, mobileSessionIndex),
    state.planOverrides,
    state.exerciseLevels,
  );

  const activeLoggedSetsCount = Object.values(state.sets || {}).filter((val) => Number(val) > 0).length;
  const hasActiveWorkout = Boolean(state.start || activeLoggedSetsCount > 0);
  const activeWorkoutLabel = state.mobileBodyPartName || `Session ${mobileSessionIndex + 1}`;

  const resetAndStartWorkout = (patch) => {
    setUndoToast(null);
    setPendingSwitchTarget(null);
    setState((value) => ({
      ...value,
      start: Date.now(),
      done: value.done || 0,
      tab: "today",
      sets: {},
      effort: {},
      sd: {},
      mobileExerciseId: null,
      workoutHistory: [{ mobileView: "home", mobileExerciseId: null }],
      timerBase: 0,
      timerStartedAt: null,
      restEndsAt: null,
      restPendingFor: null,
      warmupSession: { ...defaultState.warmupSession },
      mobileView: "exercise-list",
      ...patch,
    }));
  };

  const openMobileSession = (sessionIndex) => {
    if (hasActiveWorkout) {
      if (!state.mobileBodyPartName && mobileSessionIndex === sessionIndex) {
        resumeMobileWorkout();
        return;
      }
      setPendingSwitchTarget({ type: "session", sessionIndex, label: `Session ${sessionIndex + 1}` });
      return;
    }
    resetAndStartWorkout({
      activeSession: sessionIndex,
      mobileSessionIndex: sessionIndex,
      mobileBodyPartName: null,
    });
  };

  const openMobileBodyPart = (part) => {
    if (hasActiveWorkout) {
      if (state.mobileBodyPartName === part.name) {
        resumeMobileWorkout();
        return;
      }
      setPendingSwitchTarget({ type: "bodyPart", part, label: part.name });
      return;
    }
    resetAndStartWorkout({
      activeSession: nextOpenSession,
      mobileSessionIndex: nextOpenSession,
      mobileBodyPartName: part.name,
    });
  };

  const resumeMobileWorkout = () => {
    setState((value) => ({
      ...value,
      tab: "today",
      mobileView: value.mobileExerciseId ? "exercise" : "exercise-list",
      workoutHistory: value.workoutHistory?.length
        ? value.workoutHistory
        : [{ mobileView: "home", mobileExerciseId: null }],
    }));
  };

  const openMobileExercise = (exerciseId) => {
    setNavDirection("forward");
    setState((value) => {
      const history = Array.isArray(value.workoutHistory) && value.workoutHistory.length
        ? [...value.workoutHistory]
        : [{ mobileView: "home", mobileExerciseId: null }];
      if (value.mobileView === "exercise" && value.mobileExerciseId && value.mobileExerciseId !== exerciseId) {
        history.push({ mobileView: "exercise", mobileExerciseId: value.mobileExerciseId });
      } else if (value.mobileView !== "exercise") {
        history.push({ mobileView: "exercise-list", mobileExerciseId: null });
      }
      return {
        ...value,
        mobileExerciseId: exerciseId,
        mobileView: "exercise",
        workoutHistory: history.slice(-24),
        ...(value.mobileExerciseId !== exerciseId
          ? { timerBase: 0, timerStartedAt: null, restEndsAt: null, restPendingFor: null }
          : { timerStartedAt: null }),
      };
    });
  };

  const rawActiveExercise = mobileExerciseId ? EXERCISES.find((item) => item.id === mobileExerciseId) : null;
  const activeExercise = rawActiveExercise ? applyPlanOverride(rawActiveExercise, state.planOverrides, state.exerciseLevels) : null;
  const activeTotalSets = activeExercise?.setsCount || 3;
  const activeSetIndex = activeExercise
    ? (Array.from({ length: activeTotalSets }, (_, index) => index).find((index) => !state.sets[`${activeExercise.id}-${index}`]) ?? activeTotalSets)
    : 0;

  const completeMobileSet = (repsValue) => {
    if (!activeExercise || activeSetIndex >= activeTotalSets) return;
    const key = `${activeExercise.id}-${activeSetIndex}`;
    const loggedSetNumber = activeSetIndex + 1;
    const nextSet = activeSetIndex + 1;
    const sessionExercises = (mobileBodyPart ? exercisesForBodyPart(mobileBodyPart) : planExercises)
      .map((item) => applyPlanOverride(item, state.planOverrides, state.exerciseLevels));
    const restSec = activeExercise.restSeconds || 90;
    const restMs = restSec * 1000;
    let shouldStartRest = false;
    setState((value) => {
      const nextSets = { ...(value.sets || {}), [key]: repsValue };
      const isExDone = (item) => {
        const count = item.setsCount || 3;
        return Array.from({ length: count }, (_, idx) => idx).every((idx) => Number(nextSets[`${item.id}-${idx}`]) > 0);
      };
      const hasNextExercise = sessionExercises.some((item) => item.id !== activeExercise.id && !isExDone(item));
      shouldStartRest = nextSet < activeTotalSets || hasNextExercise;
      return {
        ...value,
        start: value.start || Date.now(),
        sets: nextSets,
        timerBase: 0,
        timerStartedAt: null,
        restTotalSeconds: restSec,
        restEndsAt: shouldStartRest ? Date.now() + restMs : null,
        restPendingFor: shouldStartRest ? { exerciseId: activeExercise.id, setIndex: nextSet } : null,
      };
    });
    setNowMs(Date.now());
    setUndoToast({ key, label: `Logged Set ${loggedSetNumber} (${repsValue})` });
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    undoTimerRef.current = window.setTimeout(() => setUndoToast(null), 5000);
  };

  const undoLastSet = () => {
    if (!undoToast?.key) return;
    const targetKey = undoToast.key;
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    setUndoToast(null);
    setState((value) => {
      const nextSets = { ...(value.sets || {}) };
      delete nextSets[targetKey];
      return {
        ...value,
        sets: nextSets,
        restEndsAt: null,
        restPendingFor: null,
      };
    });
  };

  const discardSession = () => {
    setLeaveConfirmOpen(false);
    setUndoToast(null);
    setState((value) => ({
      ...value,
      start: null,
      sets: {},
      effort: {},
      sd: {},
      mobileView: "home",
      mobileBodyPartName: null,
      mobileExerciseId: null,
      workoutHistory: [],
      timerBase: 0,
      timerStartedAt: null,
      restEndsAt: null,
      restPendingFor: null,
      warmupSession: { ...defaultState.warmupSession },
    }));
  };

  const finishSession = () => {
    setLeaveConfirmOpen(false);
    setUndoToast(null);
    if (!Object.keys(state.sets).length) {
      discardSession();
      return;
    }

    const completedSets = Object.keys(state.sets).length;
    const totalReps = Object.values(state.sets).reduce((sum, val) => sum + (Number(val) || 0), 0);
    const completedAt = Date.now();
    const durationMs = state.start ? completedAt - state.start : 0;
    const exerciseIds = [...new Set(Object.keys(state.sets).map((key) => key.replace(/-\d+$/, "")))];
    const muscles = [...new Set(exerciseIds.flatMap((id) => EXERCISES.find((exercise) => exercise.id === id)?.muscles || []))];
    const exerciseSets = {};
    const prs = [];
    const progressionSuggestions = [];

    exerciseIds.forEach((id) => {
      const rawExercise = EXERCISES.find((item) => item.id === id);
      const exercise = applyPlanOverride(rawExercise, state.planOverrides, state.exerciseLevels);
      const count = exercise?.setsCount || 3;
      const loggedVals = Array.from({ length: count }, (_, idx) => Number(state.sets[`${id}-${idx}`]))
        .filter((val) => val > 0);
      exerciseSets[id] = loggedVals;

      if (loggedVals.length > 0 && rawExercise) {
        const bestToday = Math.max(...loggedVals);
        const priorBest = state.log.reduce((maxVal, entry) => {
          const histSets = entry.exerciseSets?.[id];
          if (!Array.isArray(histSets) || !histSets.length) return maxVal;
          return Math.max(maxVal, ...histSets.map((v) => Number(v) || 0));
        }, 0);
        if (state.log.length > 0 && bestToday > priorBest) {
          prs.push(`${rawExercise.name}: ${bestToday}${isTimedExercise(exercise) ? "s" : " reps"}`);
        }

        const upperTarget = parseUpperTargetReps(exercise.target);
        if (
          loggedVals.length >= count
          && loggedVals.every((val) => val >= upperTarget)
          && exercise.variant?.hasHarder
          && exercise.variant.nextHarder
        ) {
          progressionSuggestions.push({
            exerciseId: id,
            name: rawExercise.name,
            nextLevel: exercise.variant.level + 1,
            nextVariation: exercise.variant.nextHarder.variation,
            nextTarget: exercise.variant.nextHarder.target,
          });
        }
      }
    });

    const hitAllTargets = exerciseIds.length > 0 && exerciseIds.every((id) => {
      const rawExercise = EXERCISES.find((item) => item.id === id);
      const exercise = applyPlanOverride(rawExercise, state.planOverrides, state.exerciseLevels);
      const upperTarget = parseUpperTargetReps(exercise?.target);
      const count = exercise?.setsCount || 3;
      return Array.from({ length: count }, (_, idx) => idx).every((idx) => Number(state.sets[`${id}-${idx}`]) >= upperTarget);
    });
    const canAdvance = hitAllTargets && state.track !== "D";
    const isBodyPartSession = Boolean(state.mobileBodyPartName);
    const workoutLabel = isBodyPartSession ? `${state.mobileBodyPartName} workout` : `Session ${activeSession + 1}`;
    const entry = {
      id: globalThis.crypto?.randomUUID?.() || `${completedAt}-${Math.random().toString(36).slice(2, 8)}`,
      d: completedAt,
      w: getWeekNumber(state.profile?.planStartedAt || state.log[0]?.d || completedAt),
      kind: isBodyPartSession ? "body-part" : "planned",
      bodyPart: state.mobileBodyPartName || null,
      session: isBodyPartSession ? null : activeSession,
      dur: durationMs,
      sets: completedSets,
      reps: totalReps,
      exercises: exerciseIds,
      exerciseSets,
      effort: { ...(state.effort || {}) },
      muscles,
    };
    const nextLog = [...state.log, entry];
    setState((value) => ({
      ...value,
      log: nextLog,
      hist: [...value.hist, { d: completedAt, n: completedSets, ex: exerciseIds }],
      progressionReady: canAdvance ? true : value.progressionReady,
      start: null,
      sets: {},
      effort: {},
      sd: {},
      done: isBodyPartSession ? value.done : Math.min(sessionTarget, value.done + 1),
      mobileView: "home",
      mobileBodyPartName: null,
      mobileExerciseId: null,
      workoutHistory: [],
      timerBase: 0,
      timerStartedAt: null,
      restEndsAt: null,
      restPendingFor: null,
      warmupSession: { ...defaultState.warmupSession },
    }));
    setSessionSummary({
      sessionNumber: activeSession + 1,
      workoutLabel,
      sets: completedSets,
      reps: totalReps,
      durationSeconds: Math.round(durationMs / 1000),
      muscles,
      prs,
      progressionSuggestions,
      streak: getWeeklyStreak(nextLog),
      canAdvance,
    });
  };

  const exportBackup = () => {
    const payload = JSON.stringify({ ...state, _version: STORAGE_VERSION }, null, 2);
    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `htf-backup-${dateKey(new Date())}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const importBackup = (rawText) => {
    const result = parseImportedState(rawText);
    if (result.error) return result;
    setState(result.state);
    return { ok: true };
  };

  const logout = () => {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    setState(defaultState);
    setSetupOpen(false);
    setSessionSummary(null);
    setSelectedHistoryEntry(null);
    setMobileProfileOpen(false);
  };

  const finishPlanGeneration = useCallback(() => setPlanGenerating(false), []);

  if (!state.profile) return <ProfileSetup state={state} setState={setState} onCancel={() => setTab("today")} onComplete={() => setPlanGenerating(true)} />;
  if (planGenerating) return <PlanGenerationScreen profile={state.profile} track={LEVEL_NAMES[state.track]} onFinished={finishPlanGeneration} />;
  if (setupOpen) return <ProfileSetup
    state={state}
    setState={setState}
    nameOnly={Boolean(state.profile && !String(state.profile.name || "").trim())}
    onCancel={() => setSetupOpen(false)}
    onComplete={() => setSetupOpen(false)}
  />;

  if (mobileProfileEditOpen) {
    return <MobileProfileEdit
      profile={state.profile}
      onBack={() => setMobileProfileEditOpen(false)}
      onSave={(profile) => { setState((value) => ({ ...value, profile })); setMobileProfileEditOpen(false); }}
    />;
  }

  if (sessionSummary) {
    return <MobileWorkoutSummary
      summary={sessionSummary}
      currentTrack={state.track}
      onUpgradeTrack={(nextTrack) => setState((value) => ({ ...value, track: nextTrack, progressionReady: false }))}
      onApplyExerciseProgression={(exerciseId, nextLevel) => setState((value) => ({
        ...value,
        exerciseLevels: { ...(value.exerciseLevels || {}), [exerciseId]: nextLevel },
      }))}
      onDone={() => setSessionSummary(null)}
      onViewProgress={() => { setSessionSummary(null); setTab("progress"); }}
    />;
  }

  const storageBanner = storageError ? (
    <div className="mobile-storage-banner" role="alert">
      <span>{storageError}</span>
      <button type="button" aria-label="Dismiss storage notice" onClick={() => setStorageError("")}>×</button>
    </div>
  ) : null;

  const switchDialog = (
    <SwitchSessionDialog
      open={Boolean(pendingSwitchTarget)}
      currentLabel={activeWorkoutLabel}
      nextLabel={pendingSwitchTarget?.label || "new workout"}
      loggedSetsCount={activeLoggedSetsCount}
      onKeepCurrent={() => {
        setPendingSwitchTarget(null);
        resumeMobileWorkout();
      }}
      onConfirmSwitch={() => {
        const target = pendingSwitchTarget;
        if (!target) return;
        if (target.type === "session") {
          resetAndStartWorkout({
            activeSession: target.sessionIndex,
            mobileSessionIndex: target.sessionIndex,
            mobileBodyPartName: null,
          });
        } else {
          resetAndStartWorkout({
            activeSession: nextOpenSession,
            mobileSessionIndex: nextOpenSession,
            mobileBodyPartName: target.part.name,
          });
        }
      }}
    />
  );

  const leaveDialog = (
    <LeaveSessionDialog
      open={leaveConfirmOpen}
      loggedSetsCount={activeLoggedSetsCount}
      onKeepTraining={() => setLeaveConfirmOpen(false)}
      onSaveAndPause={() => {
        setLeaveConfirmOpen(false);
        setState((value) => {
          const pausedElapsed = (value.timerBase || 0)
            + (value.timerStartedAt ? Math.max(0, Math.floor((Date.now() - value.timerStartedAt) / 1000)) : 0);
          return {
            ...value,
            mobileView: "home",
            timerBase: pausedElapsed,
            timerStartedAt: null,
          };
        });
      }}
      onDiscard={discardSession}
    />
  );

  if (tab === "today" && mobileView === "exercise-list") {
    const exercises = mobileBodyPart
      ? exercisesForBodyPart(mobileBodyPart).map((exercise) => applyPlanOverride(exercise, state.planOverrides, state.exerciseLevels))
      : planExercises;
    return <>
      <MobileSessionExercises
        title={mobileBodyPart ? mobileBodyPart.name : `Session ${mobileSessionIndex + 1}`}
        subtitle={mobileBodyPart ? "Body part exercises" : `Week ${planWeek} · ${LEVEL_NAMES[state.track]} plan`}
        exercises={exercises}
        sets={state.sets}
        warmup={state.warmupSession || defaultState.warmupSession}
        onChangeWarmup={(updater) => setState((value) => {
          const prev = value.warmupSession || defaultState.warmupSession;
          return { ...value, warmupSession: typeof updater === "function" ? updater(prev) : updater };
        })}
        onBack={() => setState((value) => ({
          ...value,
          mobileView: "home",
          timerStartedAt: null,
        }))}
        onOpenExercise={openMobileExercise}
        onFinish={() => {
          if (activeLoggedSetsCount > 0) finishSession();
          else if (state.start) setLeaveConfirmOpen(true);
          else discardSession();
        }}
      />
      {leaveDialog}
    </>;
  }

  if (tab === "today" && mobileView === "exercise" && activeExercise) {
    const sessionExercises = mobileBodyPart
      ? exercisesForBodyPart(mobileBodyPart).map((exercise) => applyPlanOverride(exercise, state.planOverrides, state.exerciseLevels))
      : planExercises;
    const currentIndex = sessionExercises.findIndex((item) => item.id === activeExercise.id);
    const isExerciseComplete = (item) => {
      const count = item.setsCount || 3;
      return Array.from({ length: count }, (_, idx) => idx).every((idx) => Boolean(state.sets[`${item.id}-${idx}`]));
    };
    const nextExercise =
      sessionExercises.slice(currentIndex + 1).find((item) => !isExerciseComplete(item))
      || sessionExercises.slice(0, Math.max(0, currentIndex)).find((item) => !isExerciseComplete(item))
      || null;

    const previousStep = state.workoutHistory?.[state.workoutHistory.length - 1];
    const previousExerciseName = previousStep?.mobileView === "exercise" && previousStep.mobileExerciseId
      ? EXERCISES.find((item) => item.id === previousStep.mobileExerciseId)?.name
      : null;
    const backLabel = previousExerciseName
      ? `Back to ${previousExerciseName}`
      : previousStep?.mobileView === "home"
        ? "Back to Train"
        : "Back to exercises";

    const sessionTotalSets = sessionExercises.reduce((total, item) => total + (item.setsCount || 3), 0);
    const sessionLoggedSets = sessionExercises.reduce((total, item) => {
      const count = item.setsCount || 3;
      return total + Array.from({ length: count }, (_, idx) => idx).filter((idx) => Number(state.sets[`${item.id}-${idx}`]) > 0).length;
    }, 0);
    const lastTimeEntry = [...state.log]
      .sort((a, b) => b.d - a.d)
      .find((entry) => Array.isArray(entry.exerciseSets?.[activeExercise.id]) && entry.exerciseSets[activeExercise.id].length > 0);
    const lastTimeSets = lastTimeEntry?.exerciseSets?.[activeExercise.id] || [];
    const restActiveForThis = Boolean(
      (state.restEndsAt && state.restEndsAt > nowMs)
      || (state.restPendingFor?.exerciseId === activeExercise.id),
    );

    return <>
      <MobileExercisePlayer
        exercise={activeExercise}
        exerciseNumber={currentIndex >= 0 ? currentIndex + 1 : 1}
        totalExercises={sessionExercises.length}
        sessionLoggedSets={sessionLoggedSets}
        sessionTotalSets={sessionTotalSets}
        lastTimeSets={lastTimeSets}
        theme={resolvedTheme}
        running={mobileTimerRunning}
        elapsed={mobileElapsedSeconds}
        restSeconds={restSeconds}
        restTotalSeconds={state.restTotalSeconds || activeExercise.restSeconds || 90}
        restActiveForThis={restActiveForThis}
        setIndex={activeSetIndex}
        sets={state.sets}
        effortRating={state.effort?.[activeExercise.id] || null}
        nextExercise={nextExercise}
        backLabel={backLabel}
        navDirection={navDirection}
        undoToast={undoToast}
        onBack={() => {
          setNavDirection("back");
          setState((value) => {
            const pausedElapsed = (value.timerBase || 0)
              + (value.timerStartedAt ? Math.max(0, Math.floor((Date.now() - value.timerStartedAt) / 1000)) : 0);
            const history = Array.isArray(value.workoutHistory) ? [...value.workoutHistory] : [];
            const target = history.pop() || { mobileView: "exercise-list", mobileExerciseId: null };
            const nextView = target.mobileView || "exercise-list";
            const nextExerciseId = nextView === "exercise" ? target.mobileExerciseId : value.mobileExerciseId;
            const changingExercise = nextView === "exercise" && nextExerciseId !== value.mobileExerciseId;
            return {
              ...value,
              mobileView: nextView,
              mobileExerciseId: nextView === "home" ? value.mobileExerciseId : nextExerciseId,
              workoutHistory: history,
              timerBase: changingExercise ? 0 : pausedElapsed,
              timerStartedAt: null,
              ...(changingExercise ? { restEndsAt: null, restPendingFor: null } : {}),
            };
          });
        }}
        onExitSession={() => {
          if (activeLoggedSetsCount > 0 || state.start) setLeaveConfirmOpen(true);
          else discardSession();
        }}
        onNextExercise={openMobileExercise}
        onFinishWorkout={finishSession}
        onToggleTimer={() => {
          setNowMs(Date.now());
          setState((value) => {
            if (value.timerStartedAt) {
              const elapsedNow = (value.timerBase || 0) + Math.max(0, Math.floor((Date.now() - value.timerStartedAt) / 1000));
              return { ...value, timerBase: elapsedNow, timerStartedAt: null };
            }
            return { ...value, timerStartedAt: Date.now(), restEndsAt: null, restPendingFor: null };
          });
        }}
        onResetTimer={() => setState((value) => ({ ...value, timerBase: 0, timerStartedAt: null }))}
        onCompleteSet={completeMobileSet}
        onUndoLastSet={undoLastSet}
        onRateEffort={(exerciseId, rating) => setState((value) => ({
          ...value,
          effort: { ...(value.effort || {}), [exerciseId]: rating },
        }))}
        onChangeLevel={(exerciseId, nextLevel) => setState((value) => ({
          ...value,
          exerciseLevels: { ...(value.exerciseLevels || {}), [exerciseId]: nextLevel },
        }))}
        onAdjustRest={(delta) => {
          setNowMs(Date.now());
          setState((value) => {
            const base = value.restEndsAt && value.restEndsAt > Date.now() ? value.restEndsAt : Date.now();
            const nextEnd = base + delta * 1000;
            const prevTotal = value.restTotalSeconds || activeExercise.restSeconds || 90;
            const nextTotal = Math.max(15, prevTotal + (delta > 0 ? delta : 0));
            return {
              ...value,
              restTotalSeconds: nextTotal,
              restEndsAt: nextEnd > Date.now() ? nextEnd : Date.now(),
            };
          });
        }}
        onSkipRest={() => setState((value) => ({ ...value, restEndsAt: null, restPendingFor: null }))}
      />
      {leaveDialog}
    </>;
  }

  const displaySession = state.start ? activeSession : nextOpenSession;
  const activeWorkoutTone = mobileBodyPart
    ? mobileBodyPart.name.toLowerCase()
    : getMuscleTone((activeExercise || planExercises[0])?.muscles?.[0] || "chest");
  const profileDialog = (
    <MobileProfileDialog
      open={mobileProfileOpen}
      profile={state.profile}
      theme={state.theme}
      storageError={storageError}
      onChangeTheme={(theme) => setState((item) => ({ ...item, theme }))}
      onExportData={exportBackup}
      onImportData={importBackup}
      onClose={() => setMobileProfileOpen(false)}
      onEdit={() => { setMobileProfileOpen(false); setMobileProfileEditOpen(true); }}
      onLogout={logout}
    />
  );

  if (tab === "today") {
    return <>
      {storageBanner}
      <MobileTrainDashboard
        state={state}
        nowMs={nowMs}
        log={state.log}
        target={sessionTarget}
        weekNumber={planWeek}
        activeSession={displaySession}
        planCount={planExercises.length}
        onOpenProfile={() => setMobileProfileOpen(true)}
        onOpenSession={openMobileSession}
        onResumeWorkout={resumeMobileWorkout}
        onOpenBodyPart={openMobileBodyPart}
        onManagePlan={() => setTab("plan")}
      />
      <Nav tab={tab} setTab={setTab} hasActiveWorkout={hasActiveWorkout} activeTone={activeWorkoutTone} />
      {profileDialog}
      {switchDialog}
    </>;
  }

  if (tab === "plan") {
    return <>
      {storageBanner}
      <MobilePlan
        state={state}
        target={sessionTarget}
        currentWeekLogs={currentWeekLogs}
        activeSession={displaySession}
        hasActiveWorkout={hasActiveWorkout}
        activeWorkoutLabel={activeWorkoutLabel}
        onOpenProfile={() => setMobileProfileOpen(true)}
        onStartSession={openMobileSession}
        onResumeWorkout={resumeMobileWorkout}
        onChangeSessionPlan={(sessionIndex, nextIds) => setState((item) => ({
          ...item,
          ...(sessionIndex === 0 ? { planIds: nextIds } : {}),
          sessionPlans: { ...(item.sessionPlans || {}), [sessionIndex]: nextIds },
        }))}
        onUpdateOverride={(exerciseId, patch) => setState((item) => ({
          ...item,
          planOverrides: { ...(item.planOverrides || {}), [exerciseId]: patch },
        }))}
        onChangeLevel={(exerciseId, nextLevel) => setState((item) => ({
          ...item,
          exerciseLevels: { ...(item.exerciseLevels || {}), [exerciseId]: nextLevel },
        }))}
        onUpgradeTrack={(nextTrack) => setState((item) => ({ ...item, track: nextTrack, progressionReady: false }))}
      />
      <Nav tab={tab} setTab={setTab} hasActiveWorkout={hasActiveWorkout} activeTone={activeWorkoutTone} />
      {profileDialog}
      {switchDialog}
    </>;
  }

  const visibleHistory = showAllHistory ? historyEntries : historyEntries.slice(0, 8);

  return (
    <>
      {storageBanner}
      <main className="app-shell ios-tab-enter" ref={pageRef}>
        <TopBar
          profile={state.profile}
          onOpenProfile={() => setMobileProfileOpen(true)}
          subtitle="Training overview"
        />
        <section className="progress-stats" aria-label="Progress summary">
          <article className="progress-stat-card">
            <span>This week</span>
            <b>{plannedWeekLogs.length}/{sessionTarget}</b>
            <div
              className="weekly-goal-segments"
              role="progressbar"
              aria-label="Weekly workout goal"
              aria-valuemin={0}
              aria-valuemax={sessionTarget}
              aria-valuenow={Math.min(plannedWeekLogs.length, sessionTarget)}
            >
              {Array.from({ length: sessionTarget }, (_, index) => (
                <span key={index} className={index < plannedWeekLogs.length ? "done" : undefined} />
              ))}
            </div>
          </article>
          <article className="progress-stat-card">
            <span>Workouts</span>
            <b>{state.log.length}</b>
          </article>
          <article className="progress-stat-card">
            <span>Sets logged</span>
            <b>{state.log.reduce((total, entry) => total + (entry.sets || 0), 0)}</b>
          </article>
        </section>
        <ProgressCharts log={state.log} startedAt={state.profile?.planStartedAt || state.log[0]?.d} onStartWorkout={() => setTab("today")} />
        {historyEntries.length > 0 && (
          <section className="card">
            <h2>Training history</h2>
            {visibleHistory.map((entry, index) => (
              <button
                type="button"
                className="exercise-row training-history-row training-history-btn"
                key={entry.id || `${entry.d}-${index}`}
                onClick={() => setSelectedHistoryEntry(entry)}
              >
                <div>
                  <b>{new Date(entry.d).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</b>
                  <span>{formatLogEntryTitle(entry)} · {entry.exercises?.length || 0} exercises{entry.reps ? ` · ${entry.reps} reps` : ""}</span>
                </div>
                <span className="training-history-meta">
                  <strong>{entry.dur ? formatElapsedTime(Math.round(entry.dur / 1000)) : "—"}</strong>
                  <Icon name="right" size={16} />
                </span>
              </button>
            ))}
            {historyEntries.length > 8 && (
              <button
                type="button"
                className="secondary full mobile-history-more"
                onClick={() => setShowAllHistory((value) => !value)}
              >
                {showAllHistory ? "Show recent" : `Show all (${historyEntries.length})`}
              </button>
            )}
          </section>
        )}
      </main>
      <Nav tab={tab} setTab={setTab} hasActiveWorkout={hasActiveWorkout} activeTone={activeWorkoutTone} />
      {profileDialog}
      <HistoryDetailDialog
        open={Boolean(selectedHistoryEntry)}
        entry={selectedHistoryEntry}
        onClose={() => setSelectedHistoryEntry(null)}
        onDelete={(targetEntry) => {
          setState((value) => ({
            ...value,
            log: value.log.filter((item) => (targetEntry.id ? item.id !== targetEntry.id : item.d !== targetEntry.d)),
          }));
        }}
      />
    </>
  );
}






