import { EXERCISES, getExerciseVariant } from "../../../data/training";
import {
  getMuscleTone,
  getWeekNumber,
  isTimedExercise,
} from "../../dashboard/utils/dashboardUtils";
import type {
  AppState,
  Equipment,
  Exercise,
  Level,
  Objective,
  PlanOverride,
  ResolvedExercise,
} from "../../../types";

export const MAX_SET_GAP_MS = 10 * 60 * 1000;
export const STALE_WORKOUT_MS = 6 * 60 * 60 * 1000;

export interface PeriodizationPhase {
  cycleWeek: 1 | 2 | 3 | 4;
  name: "Base" | "Build" | "Peak" | "Deload";
  description: string;
  setsDelta: number;
  repsDelta: number;
  restDeltaSeconds: number;
}

const PERIODIZATION_PHASES: PeriodizationPhase[] = [
  {
    cycleWeek: 1,
    name: "Base",
    description: "Establish clean form and baseline volume.",
    setsDelta: 0,
    repsDelta: 0,
    restDeltaSeconds: 0,
  },
  {
    cycleWeek: 2,
    name: "Build",
    description: "Add 1 rep per set to build work capacity.",
    setsDelta: 0,
    repsDelta: 1,
    restDeltaSeconds: 0,
  },
  {
    cycleWeek: 3,
    name: "Peak",
    description: "Peak week with an extra set and higher rep target.",
    setsDelta: 1,
    repsDelta: 2,
    restDeltaSeconds: 15,
  },
  {
    cycleWeek: 4,
    name: "Deload",
    description: "Active recovery with reduced sets to shed fatigue.",
    setsDelta: -1,
    repsDelta: -1,
    restDeltaSeconds: -15,
  },
];

export function getPeriodizationPhase(weekNumber: number = 1): PeriodizationPhase {
  const safeWeek = Math.max(1, Math.floor(Number(weekNumber) || 1));
  return PERIODIZATION_PHASES[(safeWeek - 1) % PERIODIZATION_PHASES.length];
}

export function getPlanWeek(
  state: Pick<AppState, "profile" | "log" | "deloadMode">,
  atMs: number = Date.now(),
): number {
  if (state.deloadMode) return 4;
  return getWeekNumber(state.profile?.planStartedAt || state.log?.[0]?.d || atMs, atMs);
}

function adjustTargetForPhase(target: string, phase: PeriodizationPhase): string {
  if (!phase.repsDelta) return target;
  if (isTimedExercise({ target })) {
    const match = target.match(/\d+/);
    if (!match) return target;
    const baseSec = Number(match[0]);
    const nextSec = Math.max(10, baseSec + phase.repsDelta * 5);
    return target.replace(match[0], String(nextSec));
  }
  return target.replace(/\d+/g, (numStr) => {
    const next = Math.max(3, Number(numStr) + phase.repsDelta);
    return String(next);
  });
}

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

const TRACK_LADDER_INDEX: Record<Level, number> = {
  A: 0,
  B: 1,
  C: 2,
  D: 2,
};

export function trackToLadderIndex(track: Level): number {
  return TRACK_LADDER_INDEX[track] ?? 1;
}

export function seedExerciseLevelsForTrack(
  track: Level,
  currentLevels?: Record<string, number>,
): Record<string, number> {
  const targetIdx = trackToLadderIndex(track);
  const nextLevels: Record<string, number> = { ...(currentLevels || {}) };
  for (const exercise of EXERCISES) {
    const info = getExerciseVariant(exercise, targetIdx);
    const prev = nextLevels[exercise.id];
    nextLevels[exercise.id] = typeof prev === "number" ? Math.max(prev, info.level) : info.level;
  }
  return nextLevels;
}

export function applyPlanOverride(
  exercise: Exercise | null | undefined,
  overrides?: Record<string, PlanOverride>,
  levels?: Record<string, number>,
  weekNumber: number = 1,
): ResolvedExercise | null | undefined {
  if (!exercise) return exercise;
  const override = overrides?.[exercise.id];
  const variant = getExerciseVariant(exercise, levels?.[exercise.id]);
  const phase = getPeriodizationPhase(weekNumber);
  const timed = isTimedExercise({ target: variant.target || exercise.target });
  const baseSets = override?.sets || 3;
  const baseRest = override?.rest || 90;
  const setsCount = Math.min(6, Math.max(1, baseSets + phase.setsDelta));
  const restSeconds = Math.min(300, Math.max(30, baseRest + phase.restDeltaSeconds));
  const baseTarget = override?.reps
    ? timed
      ? `${override.reps} sec`
      : String(override.reps)
    : variant.target;
  const target = override?.reps ? baseTarget : adjustTargetForPhase(baseTarget, phase);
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

export function normalizeEquipmentSelection(equipment?: Equipment[] | null): Set<Equipment> {
  const allowed = new Set<Equipment>(["bodyweight"]);
  const source =
    Array.isArray(equipment) && equipment.length ? equipment : ["bodyweight" as Equipment];
  for (const item of source) allowed.add(item);
  return allowed;
}

export function isExerciseAvailableForEquipment(
  exercise: Pick<Exercise, "equipment"> | null | undefined,
  equipment?: Equipment[] | null,
): boolean {
  const allowed = normalizeEquipmentSelection(equipment);
  return allowed.has(exercise?.equipment || "bodyweight");
}

export function buildPersonalizedSessionPlans({
  frequency = 3,
  objective = "muscle",
  equipment,
}: { frequency?: number; objective?: Objective | string; equipment?: Equipment[] } = {}): {
  planIds: string[];
  sessionPlans: Record<number, string[]>;
  planOverrides: Record<string, PlanOverride>;
} {
  const count = Math.min(6, Math.max(3, Number(frequency) || 3));
  const baseSplits = SESSION_SPLITS[count] || SESSION_SPLITS[3];
  const allowedPool = EXERCISES.filter((exercise) =>
    isExerciseAvailableForEquipment(exercise, equipment),
  );
  const allowedIds = new Set(allowedPool.map((exercise) => exercise.id));
  const sessionPlans: Record<number, string[]> = {};

  baseSplits.forEach((ids, index) => {
    const filtered: string[] = [];
    for (const id of ids) {
      if (!VALID_IDS.has(id)) continue;
      if (allowedIds.has(id)) {
        if (!filtered.includes(id)) filtered.push(id);
      } else {
        const original = EXERCISES.find((item) => item.id === id);
        const replacement = findSmartSwapExercise(original, filtered, equipment);
        if (replacement && !filtered.includes(replacement.id)) {
          filtered.push(replacement.id);
        }
      }
    }
    if (
      objective === "fat-loss" &&
      allowedIds.has("plank") &&
      !filtered.includes("plank") &&
      index % 2 === 0
    ) {
      filtered.push("plank");
    } else if (
      objective === "strength" &&
      index === 0 &&
      allowedIds.has("pull-ups") &&
      !filtered.includes("pull-ups")
    ) {
      filtered.push("pull-ups");
    } else if (
      objective === "fitness" &&
      allowedIds.has("russian-twists") &&
      !filtered.includes("russian-twists") &&
      index % 2 === 1
    ) {
      filtered.push("russian-twists");
    }
    sessionPlans[index] = [...new Set(filtered)];
  });

  const defaultOverrides: Record<string, PlanOverride> = {};
  const defaultSets = objective === "strength" ? 4 : 3;
  const defaultRest =
    objective === "strength"
      ? 120
      : objective === "fat-loss"
        ? 60
        : objective === "fitness"
          ? 75
          : 90;
  Object.values(sessionPlans)
    .flat()
    .forEach((id) => {
      defaultOverrides[id] = { sets: defaultSets, rest: defaultRest };
    });

  return {
    planIds: sessionPlans[0] || [],
    sessionPlans,
    planOverrides: defaultOverrides,
  };
}

export function getSessionPlanIds(
  sourceState: Partial<AppState> | null | undefined,
  sessionIndex: number,
): string[] {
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
  weekNumber: number = 1,
  customExercises: Exercise[] = [],
): ResolvedExercise[] {
  const catalog = customExercises.length ? [...EXERCISES, ...customExercises] : EXERCISES;
  return ids
    .map((id) => catalog.find((exercise) => exercise.id === id))
    .filter((exercise): exercise is Exercise => Boolean(exercise))
    .map((exercise) => applyPlanOverride(exercise, overrides, levels, weekNumber))
    .filter((exercise): exercise is ResolvedExercise => Boolean(exercise));
}

export function findSmartSwapExercise(
  currentExercise: Exercise | null | undefined,
  existingIds: string[] = [],
  equipment?: Equipment[],
): Exercise | null {
  const used = new Set(existingIds);
  const equipmentFiltered = EXERCISES.filter(
    (item) => !used.has(item.id) && isExerciseAvailableForEquipment(item, equipment),
  );
  const candidates = equipmentFiltered.length
    ? equipmentFiltered
    : EXERCISES.filter((item) => !used.has(item.id));
  if (!candidates.length) return null;
  if (!currentExercise) return candidates[0];

  const sourceTones = new Set(
    (currentExercise.muscles || []).map((m) => getMuscleTone(m)).filter((t) => t !== "neutral"),
  );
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

export interface MuscleShare {
  muscle: string;
  tone: ReturnType<typeof getMuscleTone>;
  raw: number;
  toneVariant: number;
  pct: number;
  index: number;
}

const MUSCLE_LABEL_ALIASES: Record<string, string[]> = {
  chest: ["pectoralis major", "pectoralis minor"],
  triceps: ["triceps brachii"],
  "front shoulders": ["anterior deltoid"],
  "side shoulders": ["lateral deltoid"],
  shoulders: ["anterior deltoid", "lateral deltoid", "rear deltoid"],
  "upper traps": ["upper trapezius"],
  back: ["latissimus dorsi", "rhomboids", "erector spinae"],
  biceps: ["biceps brachii", "brachialis"],
  forearms: ["forearm flexors"],
  grip: ["forearm flexors"],
  quads: ["quadriceps"],
  quadriceps: ["quadriceps"],
  glutes: ["gluteus maximus"],
  hamstrings: ["hamstrings"],
  calves: ["gastrocnemius", "soleus"],
  core: ["rectus abdominis", "transverse abdominis", "core"],
  "upper abs": ["rectus abdominis"],
  "lower abs": ["rectus abdominis"],
  obliques: ["obliques"],
  "hip flexors": ["hip flexors"],
};

export function computeMuscleShares(exercise: Exercise): MuscleShare[] {
  const muscleList = Array.isArray(exercise.muscles) ? exercise.muscles : [];
  const allActivationStats = [
    ...(Array.isArray(exercise.primary) ? exercise.primary : []),
    ...(Array.isArray(exercise.secondary) ? exercise.secondary : []),
    ...(Array.isArray(exercise.stabilizers) ? exercise.stabilizers : []),
  ];
  const statsByName = new Map<string, number>();
  for (const stat of allActivationStats) {
    if (stat?.name) {
      statsByName.set(stat.name.toLowerCase(), Number(stat.activation) || 0);
    }
  }
  const fallbackWeights = [45, 28, 17, 10];
  const rawShares = muscleList.map((muscle, index) => {
    const key = muscle.trim().toLowerCase();
    const explicitWeight = exercise.muscleWeights?.[muscle];
    let raw = typeof explicitWeight === "number" && explicitWeight > 0 ? explicitWeight : 0;
    if (!raw) {
      const directStat = statsByName.get(key);
      if (directStat) {
        raw = directStat;
      } else {
        const aliases = MUSCLE_LABEL_ALIASES[key] || [];
        for (const alias of aliases) {
          const matched = statsByName.get(alias);
          if (matched) {
            raw = matched;
            break;
          }
        }
      }
    }
    if (!raw) {
      raw = fallbackWeights[index] || 10;
    }
    return { muscle, tone: getMuscleTone(muscle), raw };
  });
  const totalRaw = rawShares.reduce((sum, item) => sum + item.raw, 0) || 100;
  const toneCounts: Record<string, number> = {};
  const shares = rawShares.map((item, index) => {
    const seen = toneCounts[item.tone] || 0;
    toneCounts[item.tone] = seen + 1;
    return {
      ...item,
      toneVariant: seen % 4,
      pct: Math.max(4, Math.round((item.raw / totalRaw) * 100)),
      index,
    };
  });
  if (shares.length > 0) {
    const sumPct = shares.reduce((sum, item) => sum + item.pct, 0);
    shares[0].pct = Math.max(4, shares[0].pct + (100 - sumPct));
  }
  return shares;
}

let sharedTimerAudioCtx: AudioContext | null = null;

function getTimerAudioContext(): AudioContext | null {
  try {
    const win = window as Window & { webkitAudioContext?: typeof AudioContext };
    const AudioCtx = window.AudioContext || win.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedTimerAudioCtx || sharedTimerAudioCtx.state === "closed") {
      sharedTimerAudioCtx = new AudioCtx();
    }
    return sharedTimerAudioCtx;
  } catch {
    return null;
  }
}

export function unlockTimerAudio(): void {
  try {
    const ctx = getTimerAudioContext();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
  } catch {
    // Ignore audio context restrictions on muted or locked devices.
  }
}

export function playTimerTone(frequency: number = 660, duration: number = 0.09): void {
  try {
    const ctx = getTimerAudioContext();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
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
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
  } catch {
    // Ignore audio context restrictions on muted or locked devices.
  }
}
