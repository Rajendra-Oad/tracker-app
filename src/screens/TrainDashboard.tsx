import { useState } from "react";
import { formatLogEntryTitle } from "../app/appState";
import { TopBar } from "../components/navigation/AppNavigation";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { Icon } from "../components/ui/Icon";
import { SkeletonReveal } from "../components/ui/skeleton-reveal";
import { ToggleGroup, ToggleGroupItem } from "../components/ui/toggle-group";
import { DashboardSkeletonContent } from "../features/dashboard/components/DashboardSkeleton";
import { useRubberBand } from "../hooks/useRubberBand";
import { EXERCISES } from "../data/training";
import {
  BODY_PARTS,
  dateKey,
  exercisesForBodyPart,
  formatElapsedTime,
  getGreeting,
  getMuscleTone,
  getScheduledDayForSession,
  getWeeklyStreak,
  matchesBodyPart,
  startOfWeek,
} from "../features/dashboard/utils/dashboardUtils";
import {
  computeActiveDurationMs,
  getPeriodizationPhase,
} from "../features/workout/utils/workoutSession";
import { useLiveNow } from "../hooks/useLiveNow";
import type { AppState, BodyPartDefinition, LogEntry } from "../types";

export function TrainDashboard({
  state,
  log,
  target,
  weekNumber,
  activeSession,
  planCount,
  onOpenProfile,
  onOpenSession,
  onResumeWorkout,
  onOpenBodyPart,
  onManagePlan,
  onPersonalize,
  onSetReadiness,
  onToggleDeload,
}: {
  state: AppState;
  log: LogEntry[];
  target: number;
  weekNumber: number;
  activeSession: number;
  planCount: number;
  onOpenProfile: (source: HTMLElement) => void;
  onOpenSession: (sessionIndex: number, source?: HTMLElement) => void;
  onResumeWorkout: (source?: HTMLElement) => void;
  onOpenBodyPart: (part: BodyPartDefinition, source?: HTMLElement) => void;
  onManagePlan: () => void;
  onPersonalize?: () => void;
  onSetReadiness?: (date: string, status: "fresh" | "moderate" | "sore") => void;
  onToggleDeload?: (enabled: boolean) => void;
}) {
  const firstDay = startOfWeek(new Date());
  const todayIndex = (new Date().getDay() + 6) % 7;
  const [selectedDay, setSelectedDay] = useState(todayIndex);
  const [showYearSummary, setShowYearSummary] = useState(false);

  const activeSetsCount = Object.values(state.sets || {}).filter((val) => Number(val) > 0).length;
  const hasActiveWorkout = Boolean(state.start || activeSetsCount > 0);
  const activeExerciseId =
    state.mobileExerciseId || Object.keys(state.sets || {})[0]?.split("-")[0] || null;
  const activeExercise = activeExerciseId
    ? EXERCISES.find((ex) => ex.id === activeExerciseId)
    : null;
  const activeResumeTone = state.mobileBodyPartName
    ? state.mobileBodyPartName.toLowerCase()
    : activeExercise?.muscles?.[0]
      ? getMuscleTone(activeExercise.muscles[0])
      : "chest";
  const anchorMs = state.lastSetAt || state.start;
  const nowMs = useLiveNow(Boolean(anchorMs), 1000);
  const workoutElapsed = hasActiveWorkout
    ? Math.max(0, Math.floor(computeActiveDurationMs(state, nowMs) / 1000))
    : 0;

  const weekEntries = log.filter((entry) => new Date(entry.d) >= firstDay);
  const plannedWeekEntries = weekEntries.filter((entry) => entry.kind !== "body-part");
  const currentYear = new Date().getFullYear();
  const yearEntries = log.filter((entry) => new Date(entry.d).getFullYear() === currentYear);
  const customSchedule = state.profile?.scheduleDays;
  const scheduledSession = Array.from({ length: target }, (_, index) => index).find(
    (index) => getScheduledDayForSession(index, target, customSchedule) === selectedDay,
  );
  const selectedDate = new Date(firstDay);
  selectedDate.setDate(firstDay.getDate() + selectedDay);
  const dayEntries = weekEntries.filter((entry) => dateKey(entry.d) === dateKey(selectedDate));
  const scheduledLog =
    scheduledSession === undefined
      ? null
      : plannedWeekEntries.find((entry) => entry.session === scheduledSession) || null;
  const scheduledToday = Array.from({ length: target }, (_, index) => index).find(
    (index) => getScheduledDayForSession(index, target, customSchedule) === todayIndex,
  );
  const todayComplete = weekEntries.some((entry) => dateKey(entry.d) === dateKey(new Date()));
  const streakWeeks = getWeeklyStreak(log);
  const weeklySets = weekEntries.reduce((total, entry) => total + (entry.sets || 0), 0);
  const mix = BODY_PARTS.map((part) => ({
    ...part,
    count: weekEntries.filter((entry) =>
      (entry.muscles || []).some((muscle) => matchesBodyPart(part, muscle)),
    ).length,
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
      planned: Array.from({ length: target }, (_, session) => session).some(
        (session) => getScheduledDayForSession(session, target, customSchedule) === index,
      ),
    };
  });

  const rubberRef = useRubberBand<HTMLElement>();

  return (
    <main ref={rubberRef} className="app-shell ios-tab-enter rubber-section">
      <SkeletonReveal revealKey="dashboard" skeleton={<DashboardSkeletonContent />}>
        <TopBar
          profile={state.profile}
          onOpenProfile={onOpenProfile}
          subtitle={getGreeting(state.profile?.name)}
          rightSlot={
            !hasActiveWorkout && scheduledToday !== undefined && !todayComplete ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-11 px-3 rounded-xl text-xs font-medium"
                data-origin="today"
                data-origin-id={`train-session-today-${scheduledToday}`}
                onClick={(event) => onOpenSession(scheduledToday, event.currentTarget)}
              >
                Session {scheduledToday + 1} today
              </Button>
            ) : null
          }
        />

        <div className="mobile-dashboard">
          {!state.profile && onPersonalize && (
            <Card className="rounded-2xl border bg-card p-4 gap-3">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <h2 className="text-sm font-semibold text-foreground">Personalize your plan</h2>
                  <p className="text-xs text-muted-foreground">
                    Using default Beginner routine. Set your goals in 60s.
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  className="h-11 shrink-0 rounded-xl px-4 text-xs font-semibold"
                  onClick={onPersonalize}
                >
                  Setup
                </Button>
              </div>
            </Card>
          )}
          {hasActiveWorkout && (
            <Card
              data-tone={activeResumeTone}
              data-origin="resume"
              className="mobile-resume-card"
              aria-label="Active workout"
            >
              <div className="min-w-0 flex-1">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="mobile-resume-dot inline-block h-1.5 w-1.5 rounded-full"
                    aria-hidden="true"
                  />
                  Workout in progress
                </span>
                <strong>
                  {state.mobileBodyPartName ||
                    `Session ${(state.mobileSessionIndex ?? activeSession) + 1}`}
                  {state.start ? ` · ${formatElapsedTime(workoutElapsed)}` : ""}
                  {` · ${activeSetsCount} set${activeSetsCount === 1 ? "" : "s"}`}
                </strong>
              </div>
              <Button
                type="button"
                data-origin-id="train-resume"
                className="h-10 shrink-0 px-5 rounded-xl font-medium"
                onClick={(event) => onResumeWorkout(event.currentTarget)}
              >
                Resume
              </Button>
            </Card>
          )}

          <Card
            className="mobile-week-card rounded-2xl border bg-card"
            aria-label="Weekly training summary"
          >
            <div className="mobile-week-stats">
              <div>
                <span>
                  Week {weekNumber} · {getPeriodizationPhase(weekNumber).name}
                </span>
                <strong>
                  {plannedWeekEntries.length}
                  <small> / {target} sessions</small>
                </strong>
              </div>
              <div>
                <span>Sets</span>
                <strong>{weeklySets}</strong>
              </div>
              <div>
                <span>Streak</span>
                <strong>
                  {streakWeeks}
                  <small> wk{streakWeeks === 1 ? "" : "s"}</small>
                </strong>
              </div>
            </div>
            <div className="mobile-week-days" aria-label="Select a training day">
              {days.map(({ date, key, index, completed, planned }) => (
                <button
                  type="button"
                  key={key}
                  className={`mobile-week-day ${selectedDay === index ? "selected" : ""} ${index === todayIndex ? "today" : ""} ${completed ? "completed" : ""} ${planned ? "planned" : ""}`}
                  aria-pressed={selectedDay === index}
                  aria-current={index === todayIndex ? "date" : undefined}
                  aria-label={`${date.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}${planned ? ", scheduled session" : ""}${completed ? ", workout complete" : ""}`}
                  onClick={() => setSelectedDay(index)}
                >
                  <span>{date.toLocaleDateString(undefined, { weekday: "narrow" })}</span>
                  <b>{date.getDate()}</b>
                  <i aria-hidden="true" />
                </button>
              ))}
            </div>
            <div className="mobile-muscle-mix">
              <div className="mobile-section-heading">
                <h2>Muscle mix</h2>
                <span>{mixTotal ? "This week" : "No sessions yet"}</span>
              </div>
              {mixTotal > 0 ? (
                <div
                  className="mobile-muscle-progress"
                  role="img"
                  aria-label={`This week's muscle mix: ${mix
                    .filter((part) => part.count > 0)
                    .map((part) => `${part.name} ${Math.round((part.count / mixTotal) * 100)}%`)
                    .join(", ")}`}
                >
                  <div className="mobile-muscle-track" aria-hidden="true">
                    {mix.map((part) => {
                      const percentage = Math.round((part.count / mixTotal) * 100);
                      return (
                        <i
                          key={part.name}
                          data-tone={part.name.toLowerCase()}
                          style={{ width: `${percentage}%` }}
                        />
                      );
                    })}
                  </div>
                  <div className="mobile-muscle-legend" aria-hidden="true">
                    {mix.map((part) => {
                      const percentage = Math.round((part.count / mixTotal) * 100);
                      return (
                        <span key={part.name}>
                          <i data-tone={part.name.toLowerCase()} />
                          {part.name} <b>{percentage}%</b>
                        </span>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="mobile-empty-mix">
                  <p>
                    {yearEntries.length
                      ? `${yearEntries.length} workout${yearEntries.length === 1 ? "" : "s"} completed this year.`
                      : "Complete your first workout to unlock your weekly muscle mix."}
                  </p>
                  {yearEntries.length > 0 && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-11 px-3 rounded-xl text-xs font-medium"
                        aria-expanded={showYearSummary}
                        onClick={() => setShowYearSummary((value) => !value)}
                      >
                        {showYearSummary ? "Hide yearly activity" : "View this year's activity"}{" "}
                        <Icon name="right" size={14} />
                      </Button>
                      {showYearSummary && (
                        <div
                          className="mobile-year-summary"
                          aria-label="This year's workout summary"
                        >
                          <strong>{yearEntries.length}</strong>
                          <span>
                            workout{yearEntries.length === 1 ? "" : "s"} completed in {currentYear}
                          </span>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          </Card>

          <section className="mobile-week-plan">
            <div className="mobile-section-heading">
              <h2>Weekly plan</h2>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-11 px-3 rounded-xl text-xs font-medium"
                onClick={onManagePlan}
              >
                Manage <Icon name="right" size={14} />
              </Button>
            </div>
            {dayEntries.length > 0 ? (
              <div className="mobile-session-preview completed">
                <span>
                  {dayEntries.map((entry) => formatLogEntryTitle(entry)).join(" · ")} ·{" "}
                  {selectedDate.toLocaleDateString(undefined, { weekday: "long" })}
                </span>
                <strong>
                  {dayEntries.length > 1
                    ? `${dayEntries.length} workouts complete`
                    : "Workout complete"}
                </strong>
              </div>
            ) : scheduledSession === undefined ? (
              <div className="mobile-rest-day">
                <span>{selectedDate.toLocaleDateString(undefined, { weekday: "long" })}</span>
                <strong>Rest day</strong>
                <p>Choose a scheduled day to see its exercises.</p>
              </div>
            ) : scheduledLog ? (
              <div className="mobile-session-preview completed">
                <span>
                  Session {scheduledSession + 1} ·{" "}
                  {selectedDate.toLocaleDateString(undefined, { weekday: "long" })}
                </span>
                <strong>Workout complete</strong>
              </div>
            ) : hasActiveWorkout ? (
              <button
                type="button"
                data-origin={`session-${scheduledSession}`}
                data-origin-id={`train-session-${scheduledSession}`}
                className="mobile-session-preview scheduled"
                onClick={(event) =>
                  !state.mobileBodyPartName && activeSession === scheduledSession
                    ? onResumeWorkout(event.currentTarget)
                    : onOpenSession(scheduledSession, event.currentTarget)
                }
              >
                <span>
                  Session {scheduledSession + 1} ·{" "}
                  {selectedDate.toLocaleDateString(undefined, { weekday: "long" })}
                </span>
                <strong>
                  {!state.mobileBodyPartName && activeSession === scheduledSession
                    ? "Resume workout"
                    : "Switch session"}{" "}
                  <small>{planCount} exercises</small>
                </strong>
              </button>
            ) : (
              <button
                type="button"
                data-origin={`session-${scheduledSession}`}
                data-origin-id={`train-session-${scheduledSession}`}
                className="mobile-session-preview"
                onClick={(event) => onOpenSession(scheduledSession, event.currentTarget)}
              >
                <span>
                  Session {scheduledSession + 1} ·{" "}
                  {selectedDate.toLocaleDateString(undefined, { weekday: "long" })}
                </span>
                <strong>
                  Choose exercises <Icon name="right" size={18} />
                </strong>
              </button>
            )}
          </section>

          {(onSetReadiness || onToggleDeload) && (
            <Card
              className="rounded-2xl border bg-card p-4 gap-2.5"
              aria-label="Recovery and readiness"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-foreground">
                    Recovery &amp; readiness
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {state.deloadMode
                      ? "Deload active (−1 set, −1 rep, −15s rest)"
                      : scheduledToday === undefined
                        ? "Rest day · focus on sleep & mobility"
                        : "Check in before training"}
                  </p>
                </div>
                {onToggleDeload && (
                  <Button
                    type="button"
                    size="sm"
                    variant={state.deloadMode ? "default" : "outline"}
                    aria-pressed={Boolean(state.deloadMode)}
                    className="h-11 rounded-xl px-3 text-xs font-medium"
                    onClick={() => onToggleDeload(!state.deloadMode)}
                  >
                    {state.deloadMode ? "Deload On" : "Deload"}
                  </Button>
                )}
              </div>
              {onSetReadiness && (
                <ToggleGroup
                  type="single"
                  value={
                    state.readiness?.date === dateKey(new Date()) ? state.readiness.status : ""
                  }
                  onValueChange={(val) => {
                    if (val === "fresh" || val === "moderate" || val === "sore") {
                      onSetReadiness(dateKey(new Date()), val);
                    }
                  }}
                  aria-label="Today's readiness"
                  className="w-full"
                >
                  <ToggleGroupItem value="fresh" className="h-11 flex-1 rounded-lg text-xs">
                    Fresh
                  </ToggleGroupItem>
                  <ToggleGroupItem value="moderate" className="h-11 flex-1 rounded-lg text-xs">
                    Moderate
                  </ToggleGroupItem>
                  <ToggleGroupItem value="sore" className="h-11 flex-1 rounded-lg text-xs">
                    Sore
                  </ToggleGroupItem>
                </ToggleGroup>
              )}
            </Card>
          )}

          <section className="mobile-body-parts">
            <div className="mobile-section-heading">
              <h2>Body parts</h2>
            </div>
            <div className="mobile-body-part-list">
              {BODY_PARTS.map((part) => {
                const exercises = exercisesForBodyPart(part);
                const sessions = log.filter((entry) =>
                  (entry.muscles || []).some((muscle) => matchesBodyPart(part, muscle)),
                ).length;
                return (
                  <button
                    type="button"
                    data-origin={part.name}
                    data-origin-id={`train-bodypart-${part.name}`}
                    className="mobile-body-part"
                    data-tone={part.name.toLowerCase()}
                    key={part.name}
                    onClick={(event) => onOpenBodyPart(part, event.currentTarget)}
                  >
                    <span>
                      <strong>{part.name}</strong>
                      <small>
                        {sessions} {sessions === 1 ? "session" : "sessions"} · {exercises.length}{" "}
                        exercises
                      </small>
                    </span>
                    <Icon name="right" size={16} />
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </SkeletonReveal>
    </main>
  );
}
