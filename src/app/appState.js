import { EXERCISES } from "../data/training";

export const STORAGE_KEY = "bw-tracker-v2";
export const LEGACY_STORAGE_KEY = "bw-tracker-v1";
export const STORAGE_VERSION = 2;

const validExerciseIds = new Set(EXERCISES.map((exercise) => exercise.id));
const defaultPlanIds = EXERCISES.slice(0, 8).map((exercise) => exercise.id);
const validTabs = new Set(["today", "plan", "progress"]);
const validViews = new Set(["home", "exercise-list", "exercise"]);

function normalizeExerciseIds(list) {
  if (!Array.isArray(list)) return [];
  return [...new Set(
    list
      .map((item) => (typeof item === "number" ? EXERCISES[item]?.id : item))
      .filter((id) => typeof id === "string" && validExerciseIds.has(id)),
  )];
}

function normalizeSets(rawSets) {
  if (!rawSets || typeof rawSets !== "object" || Array.isArray(rawSets)) return {};
  const next = {};
  for (const [key, value] of Object.entries(rawSets)) {
    if (!value) continue;
    const numericValue = Math.max(1, Math.round(Number(value)) || 1);
    if (/^\d+-\d+$/.test(key)) {
      const [exerciseIndex, setIndex] = key.split("-");
      const exercise = EXERCISES[Number(exerciseIndex)];
      if (exercise) next[`${exercise.id}-${setIndex}`] = numericValue;
      continue;
    }
    const exerciseId = key.replace(/-\d+$/, "");
    if (validExerciseIds.has(exerciseId) && /-\d+$/.test(key)) {
      next[key] = numericValue;
    }
  }
  return next;
}

export const defaultState = {
  disclaimerAccepted: false,
  profile: null,
  profileDraft: null,
  profileStep: 1,
  theme: "system",
  tab: "today",
  mobileView: "home",
  activeSession: 0,
  mobileSessionIndex: 0,
  mobileBodyPartName: null,
  mobileExerciseId: null,
  workoutHistory: [],
  timerBase: 0,
  timerStartedAt: null,
  restEndsAt: null,
  restTotalSeconds: 90,
  restPendingFor: null,
  track: "A",
  progressionReady: false,
  planIds: defaultPlanIds,
  sessionPlans: {},
  planOverrides: {},
  exerciseLevels: {},
  effort: {},
  done: 0,
  sets: {},
  log: [],
  warmupSession: { done: {}, seconds: 150, skipped: false },
  start: null,
  activeDurationMs: 0,
  lastSetAt: null,
};

export function formatLogEntryTitle(entry) {
  if (!entry || typeof entry !== "object") return "Workout";
  if (entry.kind === "body-part") return `${entry.bodyPart || "Body part"} · Body part`;
  return `Session ${(entry.session ?? 0) + 1}`;
}

export function normalizeLoadedState(parsed) {
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return defaultState;
  if (typeof parsed._version === "number" && Number.isFinite(parsed._version) && parsed._version > STORAGE_VERSION) {
    return { ...defaultState, _newerVersion: parsed._version };
  }
  const disclaimerAccepted = typeof parsed.disclaimerAccepted === "boolean"
    ? parsed.disclaimerAccepted
    : Boolean(parsed.profile);
  const profileStep = Number.isInteger(parsed.profileStep) ? Math.min(6, Math.max(1, parsed.profileStep)) : 1;
  const profileDraft = parsed.profileDraft && typeof parsed.profileDraft === "object" && !Array.isArray(parsed.profileDraft) ? parsed.profileDraft : null;
  const tab = validTabs.has(parsed.tab) ? parsed.tab : "today";
  const mobileExerciseId = typeof parsed.mobileExerciseId === "string" && validExerciseIds.has(parsed.mobileExerciseId) ? parsed.mobileExerciseId : null;
  const rawView = validViews.has(parsed.mobileView) ? parsed.mobileView : "home";
  const mobileView = rawView === "exercise" && !mobileExerciseId ? "exercise-list" : rawView;
  const activeSession = Number.isInteger(parsed.activeSession) && parsed.activeSession >= 0 && parsed.activeSession < 6 ? parsed.activeSession : 0;
  const mobileSessionIndex = Number.isInteger(parsed.mobileSessionIndex) && parsed.mobileSessionIndex >= 0 && parsed.mobileSessionIndex < 6 ? parsed.mobileSessionIndex : 0;
  const mobileBodyPartName = typeof parsed.mobileBodyPartName === "string" ? parsed.mobileBodyPartName : null;
  const workoutHistory = Array.isArray(parsed.workoutHistory)
    ? parsed.workoutHistory
      .filter((step) => step && typeof step === "object" && validViews.has(step.mobileView))
      .map((step) => ({
        mobileView: step.mobileView,
        mobileExerciseId: typeof step.mobileExerciseId === "string" && validExerciseIds.has(step.mobileExerciseId)
          ? step.mobileExerciseId
          : null,
      }))
      .slice(-24)
    : [];
  const timerBase = typeof parsed.timerBase === "number" && parsed.timerBase >= 0 ? parsed.timerBase : 0;
  const timerStartedAt = typeof parsed.timerStartedAt === "number" && parsed.timerStartedAt > 0 ? parsed.timerStartedAt : null;
  const restEndsAt = typeof parsed.restEndsAt === "number" && parsed.restEndsAt > 0 ? parsed.restEndsAt : null;
  const restTotalSeconds = typeof parsed.restTotalSeconds === "number" && parsed.restTotalSeconds >= 15 ? Math.min(600, Math.round(parsed.restTotalSeconds)) : 90;
  const restPendingFor = parsed.restPendingFor && typeof parsed.restPendingFor === "object"
    ? {
        exerciseId: typeof parsed.restPendingFor.exerciseId === "string" && validExerciseIds.has(parsed.restPendingFor.exerciseId)
          ? parsed.restPendingFor.exerciseId
          : null,
        setIndex: Number.isInteger(parsed.restPendingFor.setIndex) ? parsed.restPendingFor.setIndex : 0,
      }
    : null;
  const planIds = Array.isArray(parsed.planIds) ? normalizeExerciseIds(parsed.planIds) : defaultPlanIds;
  const rawLevels = parsed.exerciseLevels && typeof parsed.exerciseLevels === "object" && !Array.isArray(parsed.exerciseLevels)
    ? parsed.exerciseLevels
    : {};
  const exerciseLevels = {};
  for (const [exerciseId, level] of Object.entries(rawLevels)) {
    if (validExerciseIds.has(exerciseId) && Number.isInteger(level) && level >= 0 && level <= 5) {
      exerciseLevels[exerciseId] = level;
    }
  }
  const rawEffort = parsed.effort && typeof parsed.effort === "object" && !Array.isArray(parsed.effort)
    ? parsed.effort
    : {};
  const effort = {};
  for (const [exerciseId, val] of Object.entries(rawEffort)) {
    if (validExerciseIds.has(exerciseId) && (val === "Easy" || val === "Good" || val === "Hard")) {
      effort[exerciseId] = val;
    }
  }
  const rawSessionPlans = parsed.sessionPlans && typeof parsed.sessionPlans === "object" && !Array.isArray(parsed.sessionPlans)
    ? parsed.sessionPlans
    : {};
  const sessionPlans = {};
  for (const [key, list] of Object.entries(rawSessionPlans)) {
    const idx = Number(key);
    if (Number.isInteger(idx) && idx >= 0 && idx < 6 && Array.isArray(list)) {
      sessionPlans[idx] = normalizeExerciseIds(list);
    }
  }
  const rawOverrides = parsed.planOverrides && typeof parsed.planOverrides === "object" && !Array.isArray(parsed.planOverrides)
    ? parsed.planOverrides
    : {};
  const planOverrides = {};
  for (const [exerciseId, entry] of Object.entries(rawOverrides)) {
    if (!validExerciseIds.has(exerciseId) || !entry || typeof entry !== "object") continue;
    const setsVal = Number(entry.sets);
    const repsVal = Number(entry.reps);
    const restVal = Number(entry.rest);
    const clean = {};
    if (Number.isFinite(setsVal)) clean.sets = Math.min(6, Math.max(1, Math.round(setsVal)));
    if (Number.isFinite(repsVal)) clean.reps = Math.min(300, Math.max(1, Math.round(repsVal)));
    if (Number.isFinite(restVal)) clean.rest = Math.min(300, Math.max(30, Math.round(restVal)));
    if (Object.keys(clean).length) planOverrides[exerciseId] = clean;
  }
  const rawWarmup = parsed.warmupSession && typeof parsed.warmupSession === "object" && !Array.isArray(parsed.warmupSession)
    ? parsed.warmupSession
    : {};
  const warmupDone = {};
  if (rawWarmup.done && typeof rawWarmup.done === "object" && !Array.isArray(rawWarmup.done)) {
    for (const [k, v] of Object.entries(rawWarmup.done)) {
      if (v) warmupDone[k] = true;
    }
  }
  const warmupSession = {
    done: warmupDone,
    seconds: typeof rawWarmup.seconds === "number" && rawWarmup.seconds >= 0 && rawWarmup.seconds <= 300 ? Math.round(rawWarmup.seconds) : 150,
    skipped: Boolean(rawWarmup.skipped),
  };
  const sets = normalizeSets(parsed.sets);
  const start = typeof parsed.start === "number" && Number.isFinite(parsed.start) && parsed.start > 0 ? parsed.start : null;
  const activeDurationMs = typeof parsed.activeDurationMs === "number" && Number.isFinite(parsed.activeDurationMs) && parsed.activeDurationMs >= 0
    ? parsed.activeDurationMs
    : 0;
  const rawLastSetAt = typeof parsed.lastSetAt === "number" && Number.isFinite(parsed.lastSetAt) && parsed.lastSetAt > 0
    ? parsed.lastSetAt
    : null;
  const lastSetAt = rawLastSetAt ?? (Object.keys(sets).length > 0 ? start : null);
  const log = Array.isArray(parsed.log)
    ? parsed.log.map((entry, index) => (entry && typeof entry === "object"
      ? {
          ...entry,
          id: entry.id || `${entry.d ?? "log"}-${index}`,
          kind: entry.kind === "body-part" ? "body-part" : "planned",
          bodyPart: typeof entry.bodyPart === "string" ? entry.bodyPart : null,
          exercises: normalizeExerciseIds(entry.exercises),
        }
      : entry))
    : [];
  const {
    hist: _hist,
    bw: _bw,
    warm: _warm,
    sd: _sd,
    week: _week,
    ...restParsed
  } = parsed;
  return {
    ...defaultState,
    ...restParsed,
    disclaimerAccepted,
    profileStep,
    profileDraft,
    tab,
    mobileView,
    activeSession,
    mobileSessionIndex,
    mobileBodyPartName,
    mobileExerciseId,
    workoutHistory,
    timerBase,
    timerStartedAt,
    restEndsAt,
    restTotalSeconds,
    restPendingFor: restPendingFor?.exerciseId ? restPendingFor : null,
    progressionReady: Boolean(parsed.progressionReady),
    planIds,
    sessionPlans,
    planOverrides,
    exerciseLevels,
    effort,
    warmupSession,
    start,
    activeDurationMs,
    lastSetAt,
    sets,
    log,
  };
}

export function loadState() {
  let raw = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return defaultState;
    return normalizeLoadedState(JSON.parse(raw));
  } catch {
    if (typeof raw === "string" && raw.length > 0) {
      try {
        localStorage.setItem(`bw-tracker-backup-${Date.now()}`, raw);
      } catch {
        // Ignore storage errors when preserving corrupted state backup
      }
    }
    return defaultState;
  }
}

export function parseImportedState(rawText) {
  try {
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) || !parsed.profile || typeof parsed.profile !== "object") {
      return { error: "Backup file is missing a valid HTF profile." };
    }
    const normalized = normalizeLoadedState(parsed);
    if (normalized._newerVersion) {
      return { error: "Backup was created by a newer version of HTF." };
    }
    return { state: normalized };
  } catch {
    return { error: "Could not read backup JSON file." };
  }
}
