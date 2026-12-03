import { useMemo, useState } from "react";
import { Card } from "../../../components/ui/card";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../../components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "../../../components/ui/toggle-group";
import { EXERCISES } from "../../../data/training";
import { isTimedExercise } from "../../dashboard/utils/dashboardUtils";
import { buildSmoothPath } from "../utils/chartUtils";
import type { Exercise, LogEntry, WeightUnit } from "../../../types";

interface ExerciseSessionPoint {
  date: number;
  bestReps: number;
  bestWeight: number;
  volume: number;
  est1Rm: number;
}

export function ExerciseAnalyticsSection({
  log,
  customExercises = [],
  weightUnit = "kg",
}: {
  log: LogEntry[];
  customExercises?: Exercise[];
  weightUnit?: WeightUnit;
}) {
  const catalog = useMemo(
    () => (customExercises.length ? [...EXERCISES, ...customExercises] : EXERCISES),
    [customExercises],
  );

  const loggedExerciseIds = useMemo(() => {
    const ids = new Set<string>();
    for (const entry of log) {
      for (const id of entry.exercises || []) {
        ids.add(id);
      }
      for (const id of Object.keys(entry.exerciseSets || {})) {
        ids.add(id);
      }
    }
    return [...ids];
  }, [log]);

  const availableExercises = useMemo(() => {
    const logged = loggedExerciseIds
      .map((id) => catalog.find((ex) => ex.id === id))
      .filter((ex): ex is Exercise => Boolean(ex));
    return logged.length > 0 ? logged : catalog.slice(0, 6);
  }, [loggedExerciseIds, catalog]);

  const [selectedId, setSelectedId] = useState<string>(
    () => availableExercises[0]?.id || "push-ups",
  );
  const activeExercise =
    availableExercises.find((ex) => ex.id === selectedId) || availableExercises[0] || catalog[0];

  const pointsData: ExerciseSessionPoint[] = useMemo(() => {
    if (!activeExercise) return [];
    const sorted = [...log].sort((a, b) => a.d - b.d);
    const list: ExerciseSessionPoint[] = [];
    for (const entry of sorted) {
      const repsList = entry.exerciseSets?.[activeExercise.id];
      if (!Array.isArray(repsList) || repsList.length === 0) continue;
      const weightsList = entry.exerciseSetWeights?.[activeExercise.id] || [];
      let bestReps = 0;
      let bestWeight = 0;
      let volume = 0;
      let est1Rm = 0;
      repsList.forEach((r, idx) => {
        const reps = Number(r) || 0;
        const w = Number(weightsList[idx]) || 0;
        if (reps > bestReps) bestReps = reps;
        if (w > bestWeight) bestWeight = w;
        volume += w > 0 ? reps * w : reps;
        if (w > 0 && reps > 0) {
          const e1rm = reps === 1 ? w : Math.round(w * (1 + reps / 30) * 10) / 10;
          if (e1rm > est1Rm) est1Rm = e1rm;
        }
      });
      list.push({ date: entry.d, bestReps, bestWeight, volume, est1Rm });
    }
    return list.slice(-12);
  }, [log, activeExercise]);

  const hasWeightData = pointsData.some((p) => p.bestWeight > 0);
  const [metric, setMetric] = useState<"reps" | "weight" | "volume">("reps");
  const effectiveMetric = metric === "weight" && !hasWeightData ? "reps" : metric;
  const timed = isTimedExercise(activeExercise);

  const prBestReps = pointsData.reduce((m, p) => Math.max(m, p.bestReps), 0);
  const prBestWeight = pointsData.reduce((m, p) => Math.max(m, p.bestWeight), 0);
  const prEst1Rm = pointsData.reduce((m, p) => Math.max(m, p.est1Rm), 0);

  const values = pointsData.map((p) =>
    effectiveMetric === "weight"
      ? p.bestWeight
      : effectiveMetric === "volume"
        ? p.volume
        : p.bestReps,
  );
  const maxVal = Math.max(1, ...values);
  const chart = { left: 40, right: 344, top: 18, bottom: 132 };
  const xStep = values.length > 1 ? (chart.right - chart.left) / (values.length - 1) : 0;
  const coords: Array<[number, number]> = values.map((v, idx) => [
    values.length === 1 ? (chart.left + chart.right) / 2 : chart.left + idx * xStep,
    chart.bottom - (v / maxVal) * (chart.bottom - chart.top),
  ]);
  const linePath = coords.length > 1 ? buildSmoothPath(coords) : "";

  return (
    <Card className="rounded-[22px] border bg-card p-4 gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-foreground">Exercise PRs &amp; progression</h2>
          <p className="text-xs text-muted-foreground">Per-movement records &amp; trend</p>
        </div>
        <Select
          value={activeExercise?.id}
          onValueChange={(value) => {
            if (value) setSelectedId(value);
          }}
        >
          <SelectTrigger className="h-11 w-full sm:w-48 rounded-xl text-xs font-medium">
            <SelectValue placeholder="Choose exercise" />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {availableExercises.map((ex) => (
                <SelectItem key={ex.id} value={ex.id}>
                  {ex.name}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>

      {pointsData.length > 0 ? (
        <>
          <div className="grid grid-cols-3 gap-2 rounded-xl border border-border bg-surface-muted/60 p-2.5 text-center">
            <div>
              <span className="block text-[11px] text-muted-foreground">
                {timed ? "Best hold" : "Best reps"}
              </span>
              <strong className="text-sm font-semibold tabular-nums text-foreground">
                {prBestReps}
                {timed ? "s" : ""}
              </strong>
            </div>
            <div>
              <span className="block text-[11px] text-muted-foreground">Best load</span>
              <strong className="text-sm font-semibold tabular-nums text-foreground">
                {prBestWeight > 0 ? `${prBestWeight} ${weightUnit}` : "BW"}
              </strong>
            </div>
            <div>
              <span className="block text-[11px] text-muted-foreground">
                {prEst1Rm > 0 ? "Est. 1RM" : "Sessions"}
              </span>
              <strong className="text-sm font-semibold tabular-nums text-foreground">
                {prEst1Rm > 0 ? `${prEst1Rm} ${weightUnit}` : pointsData.length}
              </strong>
            </div>
          </div>

          <ToggleGroup
            type="single"
            value={effectiveMetric}
            onValueChange={(v) => {
              if (v === "reps" || v === "weight" || v === "volume") setMetric(v);
            }}
            aria-label="Exercise chart metric"
            className="w-full"
          >
            <ToggleGroupItem value="reps" className="h-11 flex-1 rounded-lg text-xs font-medium">
              {timed ? "Hold (s)" : "Reps"}
            </ToggleGroupItem>
            {hasWeightData && (
              <ToggleGroupItem
                value="weight"
                className="h-11 flex-1 rounded-lg text-xs font-medium"
              >
                Load ({weightUnit})
              </ToggleGroupItem>
            )}
            <ToggleGroupItem value="volume" className="h-11 flex-1 rounded-lg text-xs font-medium">
              Volume
            </ToggleGroupItem>
          </ToggleGroup>

          <svg
            viewBox="0 0 364 156"
            className="w-full overflow-visible"
            role="img"
            aria-label={`${activeExercise?.name} progression chart`}
          >
            {[0, 0.5, 1].map((ratio) => {
              const y = chart.bottom - ratio * (chart.bottom - chart.top);
              const label = Math.round(maxVal * ratio);
              return (
                <g key={ratio}>
                  <line
                    x1={chart.left}
                    x2={chart.right}
                    y1={y}
                    y2={y}
                    stroke="var(--border)"
                    strokeDasharray="3 3"
                  />
                  <text x="4" y={y + 3} fill="var(--muted)" fontSize="10" className="tabular-nums">
                    {label}
                  </text>
                </g>
              );
            })}
            {linePath && (
              <path
                d={linePath}
                fill="none"
                stroke="var(--accent)"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            )}
            {coords.map(([x, y], idx) => (
              <g key={pointsData[idx].date}>
                <circle cx={x} cy={y} r="4" fill="var(--accent)" />
                <text x={x} y="148" textAnchor="middle" fill="var(--muted)" fontSize="9">
                  {new Date(pointsData[idx].date).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                  })}
                </text>
              </g>
            ))}
          </svg>
        </>
      ) : (
        <p className="py-3 text-xs text-muted-foreground">
          Complete a session with {activeExercise?.name || "this exercise"} to unlock per-exercise
          PRs and progression charts.
        </p>
      )}
    </Card>
  );
}
