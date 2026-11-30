import { useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../../../components/ui/Icon";
import { formatWeight, KG_TO_LBS } from "../../dashboard/utils/dashboardUtils";
import { buildSmoothPath } from "../utils/chartUtils";
import type { BodyWeightEntry, Profile, WeightUnit } from "../../../types";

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
  const [y, m, d] = value.split("-").map(Number);
  if (!y || !m || !d) return Date.now();
  const now = new Date();
  return new Date(y, m - 1, d, now.getHours(), now.getMinutes(), now.getSeconds()).getTime();
}

function formatDelta(deltaKg: number, unit: WeightUnit): string {
  const val = unit === "lbs" ? deltaKg * KG_TO_LBS : deltaKg;
  const rounded = Math.round(val * 10) / 10;
  const sign = rounded > 0 ? "+" : "";
  return `${sign}${rounded} ${unit}`;
}

// ─── Bottom Sheet ────────────────────────────────────────────────────────────
function WeightSheet({
  weightUnit,
  defaultWeight,
  onSave,
  onClose,
}: {
  weightUnit: WeightUnit;
  defaultWeight: number;
  onSave: (entry: BodyWeightEntry) => void;
  onClose: () => void;
}) {
  const [weightInput, setWeightInput] = useState(() =>
    String(toDisplayValue(defaultWeight, weightUnit)),
  );
  const [dateInput, setDateInput] = useState(toTodayInputValue);
  const [noteInput, setNoteInput] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const numeric = Number(weightInput);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setError("Enter a valid weight.");
      return;
    }
    const weightKg =
      weightUnit === "lbs"
        ? Math.round((numeric / KG_TO_LBS) * 10) / 10
        : Math.round(numeric * 10) / 10;

    if (weightKg < 25 || weightKg > 250) {
      const minDisplay = weightUnit === "lbs" ? "55 lbs" : "25 kg";
      const maxDisplay = weightUnit === "lbs" ? "551 lbs" : "250 kg";
      setError(`Enter a weight between ${minDisplay} and ${maxDisplay}.`);
      return;
    }

    const trimmedNote = noteInput.trim().slice(0, 120);
    onSave({
      id: `bw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      d: parseDateInput(dateInput),
      weight: weightKg,
      ...(trimmedNote ? { note: trimmedNote } : {}),
    });
  };

  return createPortal(
    <>
      {/* Backdrop */}
      <div className="bw-sheet-backdrop" onClick={onClose} aria-hidden="true" />

      {/* Sheet */}
      <div className="bw-sheet" role="dialog" aria-modal="true" aria-label="Log body weight">
        {/* Drag handle */}
        <div className="bw-sheet-handle" aria-hidden="true" />

        {/* Header */}
        <div className="bw-sheet-header">
          <h3 className="bw-sheet-title">Log body weight</h3>
          <button type="button" className="bw-sheet-close" onClick={onClose} aria-label="Close">
            <Icon name="close" size={16} />
          </button>
        </div>

        {/* Form */}
        <form className="bw-sheet-form" onSubmit={handleSubmit} noValidate>
          {/* Weight + Date side by side */}
          <div className="bw-sheet-row">
            <label className="bw-field">
              <span>Weight ({weightUnit})</span>
              <input
                type="number"
                inputMode="decimal"
                step="0.1"
                value={weightInput}
                onChange={(e) => {
                  setError("");
                  setWeightInput(e.target.value);
                }}
                aria-label={`Weight in ${weightUnit}`}
                required
                autoFocus
              />
            </label>
            <label className="bw-field">
              <span>Date</span>
              <input
                type="date"
                value={dateInput}
                max={toTodayInputValue()}
                onChange={(e) => setDateInput(e.target.value)}
                aria-label="Weight entry date"
                required
              />
            </label>
          </div>

          {/* Note */}
          <label className="bw-field">
            <span>Note (optional)</span>
            <input
              type="text"
              maxLength={120}
              placeholder="e.g. Morning fasted"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              aria-label="Optional note"
            />
          </label>

          {error && (
            <p className="bw-form-error" role="alert">
              {error}
            </p>
          )}

          {/* Primary save button — full-width */}
          <button type="submit" className="bw-save-btn">
            <Icon name="check" size={15} />
            <span>Save entry</span>
          </button>
        </form>
      </div>
    </>,
    document.body,
  );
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
  const sorted = [...entries].sort((a, b) => a.d - b.d);
  const latestEntry = sorted[sorted.length - 1] ?? null;
  const firstEntry = sorted[0] ?? null;
  const defaultWeightKg = latestEntry?.weight ?? profile?.weight ?? 70;

  const [sheetOpen, setSheetOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const hasEntries = sorted.length > 0;

  const openSheet = () => setSheetOpen(true);
  const closeSheet = () => setSheetOpen(false);

  const handleSave = (entry: BodyWeightEntry) => {
    onAddEntry(entry);
    closeSheet();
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

  return (
    <>
      <section className="progress-chart body-weight-section" aria-label="Body weight log">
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

          {/* Only show + Log weight button once at least 1 entry exists */}
          {hasEntries && (
            <button
              type="button"
              className="bw-log-toggle"
              onClick={openSheet}
              aria-label="Log weight"
            >
              <Icon name="plus" size={14} />
              <span>Log weight</span>
            </button>
          )}
        </div>

        {/* ── Summary Pills ────────────────────────────────────────────────── */}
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

        {/* ── Empty State ──────────────────────────────────────────────────── */}
        {chartEntries.length === 0 ? (
          <div className="chart-empty-state">
            <strong>No weight entries yet</strong>
            <p>Log your body weight over time to see trends next to your workouts.</p>
            {/* Single clear CTA when no entries */}
            <button type="button" className="chart-start-button" onClick={openSheet}>
              Log first weigh-in →
            </button>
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
                  {goalDisplay !== null && goalDisplay >= scaleMin && goalDisplay <= scaleMax && (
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
                    <button
                      type="button"
                      className="bw-delete-btn"
                      aria-label={`Delete weight entry ${formatWeight(entry.weight, weightUnit)}`}
                      onClick={() => onDeleteEntry(entry.id)}
                    >
                      <Icon name="trash" size={15} />
                    </button>
                  </div>
                ))}
                {newestFirst.length > 5 && (
                  <button
                    type="button"
                    className="secondary full mobile-history-more"
                    onClick={() => setShowAll((v) => !v)}
                  >
                    {showAll ? "Show recent" : `Show all (${newestFirst.length})`}
                  </button>
                )}
              </div>
            </div>
          </>
        )}
      </section>

      {/* ── Bottom Sheet (portal-like, rendered at section level) ─────────── */}
      {sheetOpen && (
        <WeightSheet
          weightUnit={weightUnit}
          defaultWeight={defaultWeightKg}
          onSave={handleSave}
          onClose={closeSheet}
        />
      )}
    </>
  );
}
