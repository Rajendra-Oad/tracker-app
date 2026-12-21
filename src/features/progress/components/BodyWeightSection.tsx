import { useEffect, useRef, useState } from "react";
import NumberFlow from "@number-flow/react";
import { Button } from "../../../components/ui/button";
import { Card } from "../../../components/ui/card";
import { Icon } from "../../../components/ui/Icon";
import { Input } from "../../../components/ui/input";
import { formatWeight, KG_TO_LBS } from "../../dashboard/utils/dashboardUtils";
import { buildSmoothPath } from "../utils/chartUtils";
import type { BodyWeightEntry, Profile, WeightUnit } from "../../../types";

const RULER_MIN_KG = 35;
const RULER_MAX_KG = 180;
const RULER_MIN_LBS = 75;
const RULER_MAX_LBS = 400;
const RULER_STEP_PX = 8;

function clampUnitWeight(val: number, min: number, max: number): number {
  const rounded = Math.round(val * 10) / 10;
  return Math.min(max, Math.max(min, rounded));
}

function toDisplayValue(kg: number, unit: WeightUnit): number {
  const raw = unit === "lbs" ? kg * KG_TO_LBS : kg;
  return Math.round(raw * 10) / 10;
}

function toTodayInputValue(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseDateInput(value: string): number {
  if (value === toTodayInputValue()) return Date.now();
  const [y, m, d] = value.split("-").map(Number);
  if (!y || !m || !d) return Date.now();
  const now = new Date();
  return new Date(y, m - 1, d, now.getHours(), now.getMinutes(), now.getSeconds()).getTime();
}

function formatDatePill(value: string): string {
  if (value === toTodayInputValue()) return "Today · Auto";
  const [y, m, d] = value.split("-").map(Number);
  if (!y || !m || !d) return "Today · Auto";
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

function formatDelta(deltaKg: number, unit: WeightUnit): string {
  const val = unit === "lbs" ? deltaKg * KG_TO_LBS : deltaKg;
  const rounded = Math.round(val * 10) / 10;
  const sign = rounded > 0 ? "+" : "";
  return `${sign}${rounded} ${unit}`;
}

// ─── Main Section ─────────────────────────────────────────────────────────────
export function BodyWeightSection({
  profile,
  entries,
  onAddEntry,
  onDeleteEntry,
}: {
  profile: Profile | null;
  entries: BodyWeightEntry[];
  onAddEntry: (entry: BodyWeightEntry) => void;
  onDeleteEntry: (id: string) => void;
}) {
  const weightUnit: WeightUnit = profile?.weightUnit === "lbs" ? "lbs" : "kg";
  const rulerMin = weightUnit === "lbs" ? RULER_MIN_LBS : RULER_MIN_KG;
  const rulerMax = weightUnit === "lbs" ? RULER_MAX_LBS : RULER_MAX_KG;
  const rulerTickCount = Math.round((rulerMax - rulerMin) * 10) + 1;

  const sorted = [...entries].sort((a, b) => a.d - b.d);
  const latestEntry = sorted[sorted.length - 1] ?? null;
  const firstEntry = sorted[0] ?? null;
  const defaultWeightKg = latestEntry?.weight ?? profile?.weight ?? 70;
  const defaultDisplayWeight = clampUnitWeight(
    toDisplayValue(defaultWeightKg, weightUnit),
    rulerMin,
    rulerMax,
  );

  const [isLogging, setIsLogging] = useState(false);
  const [loggedSuccess, setLoggedSuccess] = useState(false);
  const [displayWeight, setDisplayWeight] = useState(() => defaultDisplayWeight);
  const [rulerViewportWidth, setRulerViewportWidth] = useState(360);
  const [dateInput, setDateInput] = useState(toTodayInputValue);
  const [showNote, setShowNote] = useState(false);
  const [noteInput, setNoteInput] = useState("");
  const [showAll, setShowAll] = useState(false);

  const rulerRef = useRef<HTMLDivElement | null>(null);
  const dateInputRef = useRef<HTMLInputElement | null>(null);
  const programmaticScrollRef = useRef(false);
  const programmaticTimerRef = useRef<number | null>(null);
  const loggedTimerRef = useRef<number | null>(null);

  const hasEntries = sorted.length > 0;

  useEffect(() => {
    return () => {
      if (programmaticTimerRef.current) window.clearTimeout(programmaticTimerRef.current);
      if (loggedTimerRef.current) window.clearTimeout(loggedTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isLogging || !rulerRef.current) return;
    setRulerViewportWidth(rulerRef.current.clientWidth || 360);
    const index = Math.round((displayWeight - rulerMin) * 10);
    rulerRef.current.scrollLeft = index * RULER_STEP_PX;
  }, [isLogging]); // eslint-disable-line react-hooks/exhaustive-deps -- align initial scroll position when opening logger

  const openLogger = () => {
    if (loggedTimerRef.current) window.clearTimeout(loggedTimerRef.current);
    setDisplayWeight(defaultDisplayWeight);
    setDateInput(toTodayInputValue());
    setNoteInput("");
    setShowNote(false);
    setLoggedSuccess(false);
    setIsLogging(true);
  };

  const closeLogger = () => {
    if (loggedTimerRef.current) window.clearTimeout(loggedTimerRef.current);
    setLoggedSuccess(false);
    setIsLogging(false);
  };

  const stepWeight = (delta: number) => {
    const next = clampUnitWeight(displayWeight + delta, rulerMin, rulerMax);
    if (next === displayWeight) return;
    setDisplayWeight(next);
    if (rulerRef.current) {
      programmaticScrollRef.current = true;
      if (programmaticTimerRef.current) window.clearTimeout(programmaticTimerRef.current);
      programmaticTimerRef.current = window.setTimeout(() => {
        programmaticScrollRef.current = false;
      }, 320);
      const targetLeft = Math.round((next - rulerMin) * 10) * RULER_STEP_PX;
      rulerRef.current.scrollTo({ left: targetLeft, behavior: "smooth" });
    }
  };

  const handleRulerScroll = () => {
    if (!rulerRef.current || programmaticScrollRef.current) return;
    const width = rulerRef.current.clientWidth;
    if (width && width !== rulerViewportWidth) {
      setRulerViewportWidth(width);
    }
    const next = clampUnitWeight(
      Math.round(rulerRef.current.scrollLeft / RULER_STEP_PX) * 0.1 + rulerMin,
      rulerMin,
      rulerMax,
    );
    if (next !== displayWeight) {
      setDisplayWeight(next);
    }
  };

  const handleDatePillClick = () => {
    const input = dateInputRef.current;
    if (!input) return;
    if (typeof input.showPicker === "function") {
      try {
        input.showPicker();
        return;
      } catch {
        // Fallback to click on browsers that restrict showPicker
      }
    }
    input.click();
  };

  const handleSave = () => {
    if (loggedSuccess) return;
    const trimmedNote = noteInput.trim().slice(0, 120);
    const weightKg =
      weightUnit === "lbs" ? Math.round((displayWeight / KG_TO_LBS) * 100) / 100 : displayWeight;
    onAddEntry({
      id: `bw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      d: parseDateInput(dateInput),
      weight: weightKg,
      ...(trimmedNote ? { note: trimmedNote } : {}),
    });
    setLoggedSuccess(true);
    loggedTimerRef.current = window.setTimeout(() => {
      setLoggedSuccess(false);
      setIsLogging(false);
    }, 600);
  };

  // ── Chart data ──────────────────────────────────────────────────────────────
  const chartEntries = sorted.slice(-12);
  const chart = { left: 44, right: 344, top: 18, bottom: 142 };
  const goalKg = profile?.goalW ?? null;

  const displayValues = chartEntries.map((e) => toDisplayValue(e.weight, weightUnit));
  const goalDisplay = goalKg ? toDisplayValue(goalKg, weightUnit) : null;
  const allValues =
    goalDisplay && displayValues.length ? [...displayValues, goalDisplay] : displayValues;

  const rawMin = allValues.length ? Math.min(...allValues) : 60;
  const rawMax = allValues.length ? Math.max(...allValues) : 80;
  const pad = Math.max(2, Math.ceil((rawMax - rawMin) * 0.2));
  const scaleMin = Math.max(0, Math.floor(rawMin - pad));
  const scaleMax = Math.ceil(rawMax + pad);
  const scaleSpan = Math.max(1, scaleMax - scaleMin);

  const yForValue = (val: number) =>
    chart.bottom - ((val - scaleMin) / scaleSpan) * (chart.bottom - chart.top);

  const xStep =
    chartEntries.length > 1 ? (chart.right - chart.left) / (chartEntries.length - 1) : 0;
  const points: Array<[number, number]> = chartEntries.map((entry, index) => [
    chartEntries.length === 1 ? (chart.left + chart.right) / 2 : chart.left + index * xStep,
    yForValue(toDisplayValue(entry.weight, weightUnit)),
  ]);

  const linePath = buildSmoothPath(points);
  const areaPath =
    points.length > 1
      ? `${linePath} L ${points[points.length - 1][0]} ${chart.bottom} L ${points[0][0]} ${chart.bottom} Z`
      : "";

  const deltaKg =
    latestEntry && firstEntry && sorted.length > 1 ? latestEntry.weight - firstEntry.weight : null;

  const newestFirst = [...sorted].reverse();
  const visibleEntries = showAll ? newestFirst : newestFirst.slice(0, 5);

  const centerTickIndex = Math.round((displayWeight - rulerMin) * 10);
  const halfVisibleTicks = Math.ceil(rulerViewportWidth / 2 / RULER_STEP_PX) + 15;
  const visibleStartTick = Math.max(0, centerTickIndex - halfVisibleTicks);
  const visibleEndTick = Math.min(rulerTickCount - 1, centerTickIndex + halfVisibleTicks);

  return (
    <>
      <Card
        className="progress-chart body-weight-section rounded-2xl border bg-card"
        aria-label="Body weight log"
      >
        {/* ── Card Header ─────────────────────────────────────────────────── */}
        <div className="progress-chart-head">
          <div>
            <h2>Body weight</h2>
            <span>
              {latestEntry
                ? `Latest ${formatWeight(latestEntry.weight, weightUnit)}${goalKg ? ` · Goal ${formatWeight(goalKg, weightUnit)}` : ""}`
                : "Track weight alongside workouts"}
            </span>
          </div>

          {/* Top-right action: Cancel while logging, + Log weight when entries exist */}
          {isLogging ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-9 px-3 rounded-xl text-xs font-medium"
              onClick={closeLogger}
            >
              Cancel
            </Button>
          ) : (
            hasEntries && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-9 px-3 rounded-xl text-xs font-medium"
                onClick={openLogger}
                aria-label="Log weight"
              >
                <Icon name="plus" size={14} />
                <span>Log weight</span>
              </Button>
            )
          )}
        </div>

        {/* ── In-Card Interactive Scale Ruler Logger ───────────────────────── */}
        {isLogging ? (
          <div className="bw-logger" role="region" aria-label="Log body weight">
            {/* Live Weight Readout + Fine-Tune Steppers */}
            <div className="bw-logger-readout-row">
              <Button
                type="button"
                size="icon"
                variant="outline"
                className="h-9 w-9 rounded-xl"
                aria-label={`Decrease weight by 0.1 ${weightUnit}`}
                disabled={displayWeight <= rulerMin || loggedSuccess}
                onClick={() => stepWeight(-0.1)}
              >
                −
              </Button>
              <div className="bw-logger-readout" aria-live="polite">
                <strong>
                  <NumberFlow
                    value={displayWeight}
                    format={{ minimumFractionDigits: 1, maximumFractionDigits: 1 }}
                  />
                </strong>
                <span>{weightUnit}</span>
              </div>
              <Button
                type="button"
                size="icon"
                variant="outline"
                className="h-9 w-9 rounded-xl"
                aria-label={`Increase weight by 0.1 ${weightUnit}`}
                disabled={displayWeight >= rulerMax || loggedSuccess}
                onClick={() => stepWeight(0.1)}
              >
                +
              </Button>
            </div>

            {/* Touch-Scrollable Scale Ruler Dial */}
            <div className="bw-dial-wrap">
              <div
                ref={rulerRef}
                className="bw-dial-scroller"
                onScroll={handleRulerScroll}
                onKeyDown={(event) => {
                  if (loggedSuccess) return;
                  if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
                    event.preventDefault();
                    stepWeight(-0.1);
                  } else if (event.key === "ArrowRight" || event.key === "ArrowUp") {
                    event.preventDefault();
                    stepWeight(0.1);
                  } else if (event.key === "PageDown") {
                    event.preventDefault();
                    stepWeight(-1);
                  } else if (event.key === "PageUp") {
                    event.preventDefault();
                    stepWeight(1);
                  } else if (event.key === "Home") {
                    event.preventDefault();
                    stepWeight(rulerMin - displayWeight);
                  } else if (event.key === "End") {
                    event.preventDefault();
                    stepWeight(rulerMax - displayWeight);
                  }
                }}
                role="slider"
                aria-label={`Body weight in ${weightUnit === "lbs" ? "pounds" : "kilograms"}`}
                aria-valuemin={rulerMin}
                aria-valuemax={rulerMax}
                aria-valuenow={displayWeight}
                aria-valuetext={`${displayWeight.toFixed(1)} ${weightUnit}`}
                tabIndex={0}
              >
                <div className="bw-dial-track">
                  <div
                    style={{
                      position: "relative",
                      width: `${rulerTickCount * RULER_STEP_PX}px`,
                      height: "48px",
                    }}
                  >
                    {Array.from({ length: visibleEndTick - visibleStartTick + 1 }, (_, offset) => {
                      const index = visibleStartTick + offset;
                      const isMajor = index % 10 === 0;
                      const tickValue = rulerMin + index / 10;
                      const showLabel = index % 50 === 0;
                      return (
                        <span
                          key={index}
                          style={{
                            position: "absolute",
                            left: `${index * RULER_STEP_PX}px`,
                            top: 0,
                          }}
                          className={`bw-dial-tick ${isMajor ? "bw-dial-tick-major" : ""}`}
                        >
                          <span className="bw-dial-tick-mark" />
                          {showLabel && <span className="bw-dial-label">{tickValue}</span>}
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>
              <div className="bw-ruler-needle" aria-hidden="true">
                <span className="bw-ruler-needle-bar" />
                <span className="bw-ruler-needle-tip" />
              </div>
            </div>

            {/* Auto Date/Time & Expandable + Note Row */}
            <div className="bw-logger-meta-row">
              <div className="bw-date-pill-wrap">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-9 px-3 rounded-xl text-xs font-medium"
                  onClick={handleDatePillClick}
                  aria-label="Select date for weight entry"
                >
                  {formatDatePill(dateInput)}
                </Button>
                <input
                  ref={dateInputRef}
                  type="date"
                  className="bw-hidden-date"
                  value={dateInput}
                  max={toTodayInputValue()}
                  onChange={(e) => {
                    if (e.target.value) setDateInput(e.target.value);
                  }}
                  tabIndex={-1}
                  aria-hidden="true"
                />
              </div>

              <Button
                type="button"
                size="sm"
                variant={showNote ? "default" : "outline"}
                className="h-9 px-3 rounded-xl text-xs font-medium"
                onClick={() => setShowNote((prev) => !prev)}
                aria-expanded={showNote}
              >
                + Note
              </Button>
            </div>

            {showNote && (
              <div className="bw-note-wrap">
                <Input
                  type="text"
                  className="h-11 rounded-xl"
                  maxLength={120}
                  placeholder="e.g. Morning fasted"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  aria-label="Optional note"
                  autoFocus
                />
              </div>
            )}

            {/* Primary Save Button & Micro-Feedback */}
            <Button
              type="button"
              className={`w-full h-12 rounded-xl font-semibold ${loggedSuccess ? "is-logged" : ""}`}
              onClick={handleSave}
            >
              {loggedSuccess ? "✓ Logged" : `Save ${displayWeight.toFixed(1)} ${weightUnit}`}
            </Button>
          </div>
        ) : (
          <>
            {/* ── Summary Pills ──────────────────────────────────────────── */}
            {hasEntries && (
              <div className="bw-summary-row">
                <div className="bw-summary-pill">
                  <span>Current</span>
                  <b>{formatWeight(latestEntry!.weight, weightUnit)}</b>
                </div>
                <div className="bw-summary-pill">
                  <span>Change</span>
                  <b>{deltaKg !== null ? formatDelta(deltaKg, weightUnit) : "—"}</b>
                </div>
                <div className="bw-summary-pill">
                  <span>Goal</span>
                  <b>{goalKg ? formatWeight(goalKg, weightUnit) : "—"}</b>
                </div>
              </div>
            )}

            {/* ── Empty State ────────────────────────────────────────────── */}
            {chartEntries.length === 0 ? (
              <div className="chart-empty-state">
                <div className="bw-ruler" aria-hidden="true">
                  <div className="bw-ruler-track">
                    {Array.from({ length: 35 }, (_, index) => {
                      const isMajor = index % 5 === 2;
                      const label =
                        weightUnit === "lbs"
                          ? index === 12
                            ? "145"
                            : index === 17
                              ? "155"
                              : index === 22
                                ? "165"
                                : null
                          : index === 12
                            ? "65"
                            : index === 17
                              ? "70"
                              : index === 22
                                ? "75"
                                : null;
                      return (
                        <span
                          key={index}
                          className={`bw-ruler-tick ${isMajor ? "bw-ruler-tick-major" : ""}`}
                        >
                          {label && <span className="bw-ruler-label">{label}</span>}
                        </span>
                      );
                    })}
                  </div>
                  <div className="bw-ruler-needle">
                    <span className="bw-ruler-needle-bar" />
                    <span className="bw-ruler-needle-tip" />
                  </div>
                </div>
                <strong>No weight entries yet</strong>
                <p>Log your body weight over time to see trends next to your workouts.</p>
                {/* Single clear CTA when no entries */}
                <Button
                  type="button"
                  className="h-10 px-5 rounded-xl font-medium"
                  onClick={openLogger}
                >
                  Log first weigh-in →
                </Button>
              </div>
            ) : (
              <>
                {/* ── Chart ───────────────────────────────────────────────────── */}
                <div className="bw-content-grid">
                  <div className="bw-chart-wrap">
                    <svg
                      viewBox="0 0 370 176"
                      role="img"
                      aria-label={`Body weight trend across ${chartEntries.length} ${chartEntries.length === 1 ? "entry" : "entries"}`}
                    >
                      <defs>
                        <linearGradient id="bw-area" x1="0" x2="0" y1="0" y2="1">
                          <stop offset="0" stopColor="var(--accent)" stopOpacity=".24" />
                          <stop offset=".5" stopColor="var(--chart-mid)" stopOpacity=".12" />
                          <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
                        </linearGradient>
                      </defs>
                      {[0, 1, 2, 3].map((step) => {
                        const val = scaleMin + (scaleSpan / 3) * step;
                        const y = chart.bottom - (step / 3) * (chart.bottom - chart.top);
                        return (
                          <g key={step}>
                            <line x1={chart.left} x2={chart.right} y1={y} y2={y} />
                            <text className="chart-y-label" x="3" y={y + 3}>
                              {Math.round(val * 10) / 10}
                            </text>
                          </g>
                        );
                      })}
                      {goalDisplay !== null &&
                        goalDisplay >= scaleMin &&
                        goalDisplay <= scaleMax && (
                          <g>
                            <line
                              className="bw-goal-line"
                              x1={chart.left}
                              x2={chart.right}
                              y1={yForValue(goalDisplay)}
                              y2={yForValue(goalDisplay)}
                            />
                            <text
                              className="bw-goal-label"
                              x={chart.right}
                              y={yForValue(goalDisplay) - 5}
                            >
                              Goal {goalDisplay}
                            </text>
                          </g>
                        )}
                      {areaPath && <path className="bw-chart-area" d={areaPath} />}
                      {points.length > 1 && <path className="progress-chart-line" d={linePath} />}
                      {chartEntries.map((entry, index) => {
                        const [x, y] = points[index];
                        const showLabel =
                          chartEntries.length <= 6 ||
                          index === 0 ||
                          index === chartEntries.length - 1 ||
                          index % 3 === 0;
                        return (
                          <g key={entry.id}>
                            <circle cx={x} cy={y} r="3.5" />
                            {showLabel && (
                              <text x={x} y="166">
                                {new Date(entry.d).toLocaleDateString(undefined, {
                                  month: "short",
                                  day: "numeric",
                                })}
                              </text>
                            )}
                            <title>
                              {new Date(entry.d).toLocaleDateString()} —{" "}
                              {formatWeight(entry.weight, weightUnit)}
                            </title>
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                  <table className="sr-only">
                    <caption>Body weight log</caption>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Weight</th>
                        <th>Note</th>
                      </tr>
                    </thead>
                    <tbody>
                      {chartEntries.map((entry) => (
                        <tr key={entry.id}>
                          <td>{new Date(entry.d).toLocaleDateString()}</td>
                          <td>{formatWeight(entry.weight, weightUnit)}</td>
                          <td>{entry.note || ""}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  {/* ── Entries List ─────────────────────────────────────────── */}
                  <div className="bw-entries-list">
                    {visibleEntries.map((entry) => (
                      <div className="bw-entry-row" key={entry.id}>
                        <div>
                          <b>{formatWeight(entry.weight, weightUnit)}</b>
                          <span>
                            {new Date(entry.d).toLocaleDateString(undefined, {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            })}
                            {entry.note ? ` · ${entry.note}` : ""}
                          </span>
                        </div>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-9 w-9 rounded-xl text-muted-foreground hover:text-destructive"
                          aria-label={`Delete weight entry ${formatWeight(entry.weight, weightUnit)}`}
                          onClick={() => onDeleteEntry(entry.id)}
                        >
                          <Icon name="trash" size={15} />
                        </Button>
                      </div>
                    ))}
                    {newestFirst.length > 5 && (
                      <Button
                        type="button"
                        variant="secondary"
                        className="h-10 px-5 rounded-xl font-medium w-full"
                        onClick={() => setShowAll((v) => !v)}
                      >
                        {showAll ? "Show recent" : `Show all (${newestFirst.length})`}
                      </Button>
                    )}
                  </div>
                </div>
              </>
            )}
          </>
        )}
      </Card>
    </>
  );
}
