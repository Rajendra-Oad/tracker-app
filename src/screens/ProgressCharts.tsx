import { useEffect, useState } from "react";
import { formatLogEntryTitle } from "../app/appState";
import { TopBar } from "../components/navigation/AppNavigation";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { Icon } from "../components/ui/Icon";
import { ToggleGroup, ToggleGroupItem } from "../components/ui/toggle-group";
import { formatElapsedTime, startOfWeek } from "../features/dashboard/utils/dashboardUtils";
import { BodyMeasurementsSection } from "../features/progress/components/BodyMeasurementsSection";
import { BodyWeightSection } from "../features/progress/components/BodyWeightSection";
import { ExerciseAnalyticsSection } from "../features/progress/components/ExerciseAnalyticsSection";
import { useRubberBand } from "../hooks/useRubberBand";
import { buildSmoothPath } from "../features/progress/utils/chartUtils";
import type { BodyMeasurementEntry, BodyWeightEntry, Exercise, LogEntry, Profile } from "../types";

export function ProgressCharts({
  log,
  startedAt,
  onStartWorkout,
}: {
  log: LogEntry[];
  startedAt?: number | null;
  onStartWorkout: (source?: HTMLElement) => void;
}) {
  const [showFocusInfo, setShowFocusInfo] = useState(false);
  const [chartMetric, setChartMetric] = useState<"sessions" | "reps">("sessions");
  const [chartRange, setChartRange] = useState<"6w" | "12w" | "all">("6w");

  useEffect(() => {
    if (!showFocusInfo) return undefined;
    const handleKeyDown = (event: KeyboardEvent) => {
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
  const availableWeeks = Math.max(
    1,
    Math.floor((currentMonday.getTime() - journeyStart.getTime()) / 604800000) + 1,
  );
  const maxWeeks = chartRange === "6w" ? 6 : chartRange === "12w" ? 12 : 52;
  const weekCount = Math.min(maxWeeks, availableWeeks);
  const chartStart = new Date(currentMonday);
  chartStart.setDate(chartStart.getDate() - (weekCount - 1) * 7);
  const weeks = Array.from({ length: weekCount }, (_, index) => {
    const start = new Date(chartStart);
    start.setDate(start.getDate() + index * 7);
    const end = new Date(start);
    end.setDate(end.getDate() + 7);
    const weekEntries = validLog.filter(
      (entry) => new Date(entry.d) >= start && new Date(entry.d) < end,
    );
    const count =
      chartMetric === "reps"
        ? weekEntries.reduce((sum, entry) => sum + (Number(entry.reps) || 0), 0)
        : weekEntries.length;
    return { start, count };
  });
  const maxCount = Math.max(1, ...weeks.map((week) => week.count));
  const scaleStep = chartMetric === "reps" ? 10 : 3;
  const scaleMax = Math.max(scaleStep, Math.ceil(maxCount / scaleStep) * scaleStep);
  const chart = { left: 42, right: 344, top: 18, bottom: 142 };
  const xStep = weeks.length > 1 ? (chart.right - chart.left) / (weeks.length - 1) : 0;
  const points: Array<[number, number]> = weeks.map((week, index) => [
    chart.left + index * xStep,
    chart.bottom - (week.count / scaleMax) * (chart.bottom - chart.top),
  ]);
  const linePath = buildSmoothPath(points);
  const areaPath = points.length
    ? `${linePath} L ${points[points.length - 1][0]} ${chart.bottom} L ${points[0][0]} ${chart.bottom} Z`
    : "";
  const muscles = new Map<string, number>();
  validLog.forEach((entry) =>
    (entry.muscles || []).forEach((muscle) => muscles.set(muscle, (muscles.get(muscle) || 0) + 1)),
  );
  const focus = [...muscles.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const maxFocus = Math.max(1, ...focus.map(([, count]) => count));

  const previewBars: Array<[string, number]> = [
    ["Chest", 64],
    ["Back", 46],
    ["Legs", 32],
  ];

  return (
    <>
      <Card
        className={`progress-chart rounded-[22px] border bg-card ${!hasHistory ? "progress-chart-empty" : ""}`}
      >
        <div className="progress-chart-head">
          <div>
            <h2>
              {chartMetric === "reps" && hasHistory ? "Training volume" : "Workout consistency"}
            </h2>
            <span>
              {chartMetric === "reps" && hasHistory ? "Reps per week" : "Sessions per week"}
            </span>
          </div>
          {hasHistory && (
            <div className="flex flex-wrap items-center gap-1.5">
              <ToggleGroup
                type="single"
                value={chartRange}
                onValueChange={(value) => {
                  if (value === "6w" || value === "12w" || value === "all") setChartRange(value);
                }}
                aria-label="Chart timeframe"
              >
                <ToggleGroupItem value="6w" className="h-11 rounded-lg px-2.5 text-xs font-medium">
                  6W
                </ToggleGroupItem>
                <ToggleGroupItem value="12w" className="h-11 rounded-lg px-2.5 text-xs font-medium">
                  12W
                </ToggleGroupItem>
                <ToggleGroupItem value="all" className="h-11 rounded-lg px-2.5 text-xs font-medium">
                  All
                </ToggleGroupItem>
              </ToggleGroup>
              <ToggleGroup
                type="single"
                value={chartMetric}
                onValueChange={(value) => {
                  if (value) setChartMetric(value as "sessions" | "reps");
                }}
                aria-label="Chart metric"
              >
                <ToggleGroupItem
                  value="sessions"
                  className="h-11 rounded-lg px-3 text-xs font-medium"
                >
                  Sessions
                </ToggleGroupItem>
                <ToggleGroupItem value="reps" className="h-11 rounded-lg px-3 text-xs font-medium">
                  Reps
                </ToggleGroupItem>
              </ToggleGroup>
            </div>
          )}
        </div>
        {!hasHistory ? (
          <div className="chart-empty-state">
            <div className="chart-empty-illustration" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
            <strong>Your fitness journey starts here</strong>
            <p>Complete your first workout to see your progress.</p>
            <Button
              type="button"
              data-origin-id="progress-start-workout"
              className="h-10 px-5 rounded-xl font-medium"
              onClick={(event) => onStartWorkout(event.currentTarget)}
            >
              Start workout →
            </Button>
          </div>
        ) : (
          <svg
            viewBox="0 0 370 176"
            role="img"
            aria-label={`Completed ${chartMetric === "reps" ? "reps" : "workouts"} per week from ${weeks[0].start.toLocaleDateString(undefined, { month: "short", day: "numeric" })} to now`}
          >
            <defs>
              <linearGradient id="activity-area" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="var(--accent)" stopOpacity=".26" />
                <stop offset=".5" stopColor="var(--chart-mid)" stopOpacity=".13" />
                <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
              </linearGradient>
            </defs>
            {[0, 1, 2, 3].map((step) => {
              const y = chart.bottom - (step / 3) * (chart.bottom - chart.top);
              const label = Math.round((scaleMax / 3) * step);
              return (
                <g key={step}>
                  <line x1={chart.left} x2={chart.right} y1={y} y2={y} />
                  <text className="chart-y-label" x="3" y={y + 3}>
                    {label}
                  </text>
                </g>
              );
            })}
            <path className="progress-chart-area" d={areaPath} />
            <path className="progress-chart-line" d={linePath} />
            {weeks.map((week, index) => {
              const [x, y] = points[index];
              const unit = chartMetric === "reps" ? "rep" : "session";
              return (
                <g key={week.start.toISOString()}>
                  <circle cx={x} cy={y} r="3.5" />
                  <text x={x} y="166">
                    {week.start.toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                  </text>
                  <title>
                    {week.count} {unit}
                    {week.count === 1 ? "" : "s"}
                  </title>
                </g>
              );
            })}
          </svg>
        )}
        {hasHistory && (
          <>
            <table className="sr-only">
              <caption>{chartMetric === "reps" ? "Reps per week" : "Workouts per week"}</caption>
              <thead>
                <tr>
                  <th>Week</th>
                  <th>{chartMetric === "reps" ? "Reps" : "Sessions"}</th>
                </tr>
              </thead>
              <tbody>
                {weeks.map((week) => (
                  <tr key={week.start.toISOString()}>
                    <td>
                      {week.start.toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                    </td>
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
      </Card>
      <Card className="muscle-progress rounded-[22px] border bg-card">
        <div className="progress-chart-head">
          <div className="progress-chart-title">
            <h2>Training focus</h2>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-11 w-11 rounded-lg"
              aria-label="About training focus"
              aria-expanded={showFocusInfo}
              aria-controls="training-focus-tooltip"
              onClick={() => setShowFocusInfo((value) => !value)}
            >
              <Icon name="info" size={14} />
            </Button>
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
        {focus.length ? (
          focus.map(([muscle, count]) => (
            <div className="focus-progress" key={muscle}>
              <div>
                <span>{muscle}</span>
                <b>
                  {count} session{count === 1 ? "" : "s"}
                </b>
              </div>
              <i>
                <span style={{ width: `${(count / maxFocus) * 100}%` }} />
              </i>
            </div>
          ))
        ) : (
          <div className="focus-preview" aria-label="Preview of muscle focus bars">
            {previewBars.map(([muscle, width]) => (
              <div className="focus-progress focus-progress-ghost" key={muscle}>
                <div>
                  <span>{muscle}</span>
                  <b>0 sessions</b>
                </div>
                <i>
                  <span style={{ width: `${width}%` }} />
                </i>
              </div>
            ))}
          </div>
        )}
      </Card>
    </>
  );
}

export function ProgressView({
  profile,
  log,
  bodyWeightLog,
  measurementsLog = [],
  customExercises = [],
  plannedWeekLogs,
  sessionTarget,
  historyEntries,
  onOpenProfile,
  onStartWorkout,
  onSelectHistoryEntry,
  onAddBodyWeight,
  onDeleteBodyWeight,
  onAddMeasurement,
  onDeleteMeasurement,
}: {
  profile: Profile | null;
  log: LogEntry[];
  bodyWeightLog: BodyWeightEntry[];
  measurementsLog?: BodyMeasurementEntry[];
  customExercises?: Exercise[];
  plannedWeekLogs: LogEntry[];
  sessionTarget: number;
  historyEntries: LogEntry[];
  onOpenProfile: (source: HTMLElement) => void;
  onStartWorkout: (source?: HTMLElement) => void;
  onSelectHistoryEntry: (entry: LogEntry, source?: HTMLElement) => void;
  onAddBodyWeight: (entry: BodyWeightEntry) => void;
  onDeleteBodyWeight: (id: string) => void;
  onAddMeasurement?: (entry: BodyMeasurementEntry) => void;
  onDeleteMeasurement?: (id: string) => void;
}) {
  const [showAllHistory, setShowAllHistory] = useState(false);
  const visibleHistory = showAllHistory ? historyEntries : historyEntries.slice(0, 8);

  const rubberRef = useRubberBand<HTMLElement>();

  return (
    <main ref={rubberRef} className="app-shell ios-tab-enter rubber-section">
      <TopBar profile={profile} onOpenProfile={onOpenProfile} subtitle="Training overview" />
      <section className="progress-stats" aria-label="Progress summary">
        <Card className="progress-stat-card rounded-2xl border bg-card">
          <span>This week</span>
          <b>
            {plannedWeekLogs.length}/{sessionTarget}
          </b>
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
        </Card>
        <Card className="progress-stat-card rounded-2xl border bg-card">
          <span>Workouts</span>
          <b>{log.length}</b>
        </Card>
        <Card className="progress-stat-card rounded-2xl border bg-card">
          <span>Sets logged</span>
          <b>{log.reduce((total, entry) => total + (entry.sets || 0), 0)}</b>
        </Card>
      </section>
      <ProgressCharts
        log={log}
        startedAt={profile?.planStartedAt || log[0]?.d}
        onStartWorkout={onStartWorkout}
      />
      <ExerciseAnalyticsSection
        log={log}
        customExercises={customExercises}
        weightUnit={profile?.weightUnit || "kg"}
      />
      <BodyWeightSection
        profile={profile}
        entries={bodyWeightLog}
        onAddEntry={onAddBodyWeight}
        onDeleteEntry={onDeleteBodyWeight}
      />
      {onAddMeasurement && onDeleteMeasurement && (
        <BodyMeasurementsSection
          entries={measurementsLog}
          onAddEntry={onAddMeasurement}
          onDeleteEntry={onDeleteMeasurement}
        />
      )}
      {historyEntries.length > 0 && (
        <Card className="rounded-[28px] border bg-card p-4 gap-3">
          <h2>Training history</h2>
          {visibleHistory.map((entry, index) => (
            <button
              type="button"
              className="exercise-row training-history-row training-history-btn"
              key={entry.id || `${entry.d}-${index}`}
              onClick={(event) => onSelectHistoryEntry(entry, event.currentTarget)}
            >
              <div>
                <b>
                  {new Date(entry.d).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </b>
                <span>
                  {formatLogEntryTitle(entry)} · {entry.exercises?.length || 0} exercises
                  {entry.reps ? ` · ${entry.reps} reps` : ""}
                </span>
              </div>
              <span className="training-history-meta">
                <strong>{entry.dur ? formatElapsedTime(Math.round(entry.dur / 1000)) : "—"}</strong>
                <Icon name="right" size={16} />
              </span>
            </button>
          ))}
          {historyEntries.length > 8 && (
            <Button
              type="button"
              variant="secondary"
              className="h-10 px-5 rounded-xl font-medium w-full"
              onClick={() => setShowAllHistory((value) => !value)}
            >
              {showAllHistory ? "Show recent" : `Show all (${historyEntries.length})`}
            </Button>
          )}
        </Card>
      )}
    </main>
  );
}
