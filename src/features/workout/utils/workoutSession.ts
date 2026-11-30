import { EXERCISES, getExerciseVariant } from "../../../data/training";
import { getMuscleTone, isTimedExercise } from "../../dashboard/utils/dashboardUtils";
import type { AppState, Exercise, Objective, PlanOverride, ResolvedExercise } from "../../../types";

export const MAX_SET_GAP_MS = 10 * 60 * 1000;
export const STALE_WORKOUT_MS = 6 * 60 * 60 * 1000;

export function computeActiveDurationMs(
  workoutState: Pick<AppState, "activeDurationMs" | "lastSetAt" | "start"> | null | undefined,
  atMs: number = Date.now(),
): number {
  const base = Number(workoutState?.activeDurationMs) || 0;
  const anchor = workoutState?.lastSetAt || workoutState?.start;
  if (!anchor) return base;
  const tail = Math.min(MAX_SET_GAP_MS, Math.max(0, atMs - anchor));
  return base + tail;
}

export function formatRestShort(seconds: number = 90): string {
  const safe = Math.max(0, Math.round(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function applyPlanOverride(
  exercise: Exercise | null | undefined,
  overrides?: Record<string, PlanOverride>,
  levels?: Record<string, number>,
): ResolvedExercise | null | undefined {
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

const VALID_IDS = new Set(EXERCISES.map((exercise) => exercise.id));

const SESSION_SPLITS: Record<number, string[][]> = {
  3: [
    ["push-ups", "table-rows", "shoulder-press", "squats", "plank", "crunches"],
    ["chair-dips", "pull-ups", "lateral-raises", "split-squats", "bicep-curls", "leg-raises"],
    ["bench-press", "deadlifts", "tricep-extensions", "lunges", "calf-raises", "russian-twists"],
  ],
  4: [
    ["push-ups", "bench-press", "shoulder-press", "chair-dips", "tricep-extensions", "plank"],
    ["squats", "split-squats", "lunges", "calf-raises", "leg-extensions", "leg-raises"],
    ["pull-ups", "table-rows", "lateral-raises", "bicep-curls", "crunches", "russian-twists"],
    ["push-ups", "deadlifts", "shoulder-press", "squats", "table-rows", "plank"],
  ],
  5: [
    ["push-ups", "bench-press", "chair-dips", "tricep-extensions", "lateral-raises"],
    ["pull-ups", "table-rows", "bicep-curls", "plank", "russian-twists"],
    ["squats", "split-squats", "lunges", "calf-raises", "leg-extensions"],
    ["shoulder-press", "push-ups", "pull-ups", "crunches", "leg-raises"],
    ["deadlifts", "bench-press", "table-rows", "lunges", "plank"],
  ],
  6: [
    ["push-ups", "bench-press", "chair-dips", "tricep-extensions"],
    ["pull-ups", "table-rows", "bicep-curls", "crunches"],
    ["squats", "lunges", "calf-raises", "leg-extensions"],
    ["shoulder-press", "lateral-raises", "plank", "russian-twists"],
    ["push-ups", "pull-ups", "bench-press", "leg-raises"],
    ["deadlifts", "split-squats", "calf-raises", "plank"],
  ],
};

export function buildPersonalizedSessionPlans({
  frequency = 3,
  objective = "muscle",
}: { frequency?: number; objective?: Objective | string } = {}): {
  planIds: string[];
  sessionPlans: Record<number, string[]>;
  planOverrides: Record<string, PlanOverride>;
} {
  const count = Math.min(6, Math.max(3, Number(frequency) || 3));
  const baseSplits = SESSION_SPLITS[count] || SESSION_SPLITS[3];
  const sessionPlans: Record<number, string[]> = {};

  baseSplits.forEach((ids, index) => {
    const filtered = ids.filter((id) => VALID_IDS.has(id));
    if (objective === "fat-loss" && !filtered.includes("plank") && index % 2 === 0) {
      filtered.push("plank");
    } else if (objective === "strength" && index === 0 && !filtered.includes("pull-ups")) {
      filtered.push("pull-ups");
    } else if (objective === "fitness" && !filtered.includes("russian-twists") && index % 2 === 1) {
      filtered.push("russian-twists");
    }
    sessionPlans[index] = [...new Set(filtered)];
  });

  const defaultOverrides: Record<string, PlanOverride> = {};
  const defaultSets = objective === "strength" ? 4 : 3;
  const defaultRest = objective === "strength" ? 120 : objective === "fat-loss" ? 60 : objective === "fitness" ? 75 : 90;
  Object.values(sessionPlans).flat().forEach((id) => {
    defaultOverrides[id] = { sets: defaultSets, rest: defaultRest };
  });

  return {
    planIds: sessionPlans[0] || [],
    sessionPlans,
    planOverrides: defaultOverrides,
  };
}

export function getSessionPlanIds(sourceState: Partial<AppState> | null | undefined, sessionIndex: number): string[] {
  const perSession = sourceState?.sessionPlans?.[sessionIndex];
  if (Array.isArray(perSession)) return perSession;
  if (sessionIndex === 0 && Array.isArray(sourceState?.planIds)) return sourceState.planIds;
  const target = Math.min(6, Math.max(3, Number(sourceState?.profile?.frequency) || 3));
  const split = (SESSION_SPLITS[target] || SESSION_SPLITS[3])[sessionIndex];
  if (Array.isArray(split)) return split.filter((id) => VALID_IDS.has(id));
  return Array.isArray(sourceState?.planIds) ? sourceState.planIds : SESSION_SPLITS[3][0];
}

export function buildExercisesForIds(
  ids: string[],
  overrides?: Record<string, PlanOverride>,
  levels?: Record<string, number>,
): ResolvedExercise[] {
  return ids
    .map((id) => EXERCISES.find((exercise) => exercise.id === id))
    .filter((exercise): exercise is Exercise => Boolean(exercise))
    .map((exercise) => applyPlanOverride(exercise, overrides, levels))
    .filter((exercise): exercise is ResolvedExercise => Boolean(exercise));
}

export function findSmartSwapExercise(currentExercise: Exercise | null | undefined, existingIds: string[] = []): Exercise | null {
  const used = new Set(existingIds);
  const candidates = EXERCISES.filter((item) => !used.has(item.id));
  if (!candidates.length) return null;
  if (!currentExercise) return candidates[0];

  const sourceTones = new Set((currentExercise.muscles || []).map((m) => getMuscleTone(m)).filter((t) => t !== "neutral"));
  const primaryTone = getMuscleTone(currentExercise.muscles?.[0] || "");
  let best = candidates[0];
  let bestScore = -1;

  for (const candidate of candidates) {
    let score = candidate.category === currentExercise.category ? 2 : 0;
    const candTones = (candidate.muscles || []).map((m) => getMuscleTone(m));
    if (primaryTone !== "neutral" && candTones[0] === primaryTone) score += 6;
    for (const tone of candTones) {
      if (sourceTones.has(tone)) score += 3;
    }
    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  }
  return best;
}

export function playTimerTone(frequency: number = 660, duration: number = 0.09): void {
  try {
    const win = window as Window & { webkitAudioContext?: typeof AudioContext };
    const AudioCtx = window.AudioContext || win.webkitAudioContext;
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
