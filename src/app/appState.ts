import { EXERCISES } from "../data/training";
import { ExerciseSchema, PlanOverrideSchema } from "../schemas/exercise";
import {
  BodyMeasurementEntrySchema,
  BodyWeightEntrySchema,
  EffortRatingSchema,
  LogEntrySchema,
} from "../schemas/log";
import { LevelSchema, ProfileDraftSchema, ProfileSchema } from "../schemas/profile";
import {
  AppStateSchema,
  AppTabSchema,
  MobileViewSchema,
  ThemeModeSchema,
  WarmupSessionSchema,
  WorkoutHistoryStepSchema,
} from "../schemas/state";
import type {
  AppState,
  BodyMeasurementEntry,
  BodyWeightEntry,
  EffortRating,
  Exercise,
  LogEntry,
  PlanOverride,
  RestPendingTarget,
  ThemeMode,
} from "../types";

export const STORAGE_KEY = "bw-tracker-v2";
export const LEGACY_STORAGE_KEY = "bw-tracker-v1";
export const THEME_STORAGE_KEY = "htf-theme";
export const BACKUP_PREFIX = "bw-tracker-backup-";
export const MAX_CORRUPT_BACKUPS = 3;
export const STORAGE_VERSION = 2;

const validExerciseIds = new Set<string>(EXERCISES.map((exercise) => exercise.id));
const defaultPlanIds = EXERCISES.slice(0, 8).map((exercise) => exercise.id);

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function buildValidIdSet(extraIds?: Set<string>): Set<string> {
  if (!extraIds || extraIds.size === 0) return validExerciseIds;
  return new Set([...validExerciseIds, ...extraIds]);
}

function normalizeExerciseIds(list: unknown, extraIds?: Set<string>): string[] {
  if (!Array.isArray(list)) return [];
  const allowed = buildValidIdSet(extraIds);
  return [
    ...new Set(
      list
        .map((item) => (typeof item === "number" ? EXERCISES[item]?.id : item))
        .filter((id): id is string => typeof id === "string" && allowed.has(id)),
    ),
  ];
}

function normalizeSets(rawSets: unknown, extraIds?: Set<string>): Record<string, number> {
  if (!isRecord(rawSets)) return {};
  const allowed = buildValidIdSet(extraIds);
  const next: Record<string, number> = {};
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
    if (allowed.has(exerciseId) && /-\d+$/.test(key)) {
      next[key] = numericValue;
    }
  }
  return next;
}

function normalizeSetWeights(rawWeights: unknown, extraIds?: Set<string>): Record<string, number> {
  if (!isRecord(rawWeights)) return {};
  const allowed = buildValidIdSet(extraIds);
  const next: Record<string, number> = {};
  for (const [key, value] of Object.entries(rawWeights)) {
    const numericValue = Number(value);
    if (!Number.isFinite(numericValue) || numericValue <= 0) continue;
    const exerciseId = key.replace(/-\d+$/, "");
    if (allowed.has(exerciseId) && /-\d+$/.test(key)) {
      next[key] = Math.round(numericValue * 10) / 10;
    }
  }
  return next;
}

export const defaultState: AppState = {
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
  setWeights: {},
  log: [],
  bodyWeightLog: [],
  customExercises: [],
  measurementsLog: [],
  deloadMode: false,
  readiness: null,
  warmupSession: { done: {}, seconds: 150, skipped: false },
  start: null,
  activeDurationMs: 0,
  lastSetAt: null,
};

export function formatLogEntryTitle(entry: Partial<LogEntry> | null | undefined): string {
  if (!entry || typeof entry !== "object") return "Workout";
  if (entry.kind === "body-part") return `${entry.bodyPart || "Body part"} · Body part`;
  return `Session ${(entry.session ?? 0) + 1}`;
}

/**
 * Migrates raw parsed storage objects from older versions to the current STORAGE_VERSION shape
 * before Zod validation runs.
 */
export function migrate(raw: Record<string, unknown>): Record<string, unknown> {
  const version =
    typeof raw._version === "number" && Number.isInteger(raw._version) ? raw._version : 1;

  switch (version) {
    case 0:
    case 1: {
      const { hist: _hist, bw: _bw, warm: _warm, sd: _sd, week: _week, ...rest } = raw;
      const customIds = new Set(
        Array.isArray(raw.customExercises)
          ? raw.customExercises
              .filter((item): item is Record<string, unknown> => isRecord(item))
              .map((item) => (typeof item.id === "string" ? item.id : ""))
              .filter(Boolean)
          : [],
      );
      return {
        ...rest,
        _version: STORAGE_VERSION,
        disclaimerAccepted:
          typeof raw.disclaimerAccepted === "boolean"
            ? raw.disclaimerAccepted
            : Boolean(raw.profile),
        planIds: Array.isArray(raw.planIds)
          ? normalizeExerciseIds(raw.planIds, customIds)
          : defaultPlanIds,
        sets: normalizeSets(raw.sets, customIds),
        log: Array.isArray(raw.log)
          ? raw.log.map((entry, index) =>
              isRecord(entry)
                ? {
                    ...entry,
                    id:
                      typeof entry.id === "string" && entry.id
                        ? entry.id
                        : `${entry.d ?? "log"}-${index}`,
                    exercises: normalizeExerciseIds(entry.exercises, customIds),
                  }
                : entry,
            )
          : [],
      };
    }
    case STORAGE_VERSION:
    default:
      return Array.isArray(raw.bodyWeightLog) ? raw : { ...raw, bodyWeightLog: [] };
  }
}

function recoverStateFields(raw: Record<string, unknown>): AppState {
  const customExercises: Exercise[] = Array.isArray(raw.customExercises)
    ? raw.customExercises
        .map((item) => ExerciseSchema.safeParse(item))
        .filter((res) => res.success)
        .map((res) => res.data)
    : [];
  const customIds = new Set(customExercises.map((ex) => ex.id));
  const allowedIds = buildValidIdSet(customIds);

  const disclaimerAccepted =
    typeof raw.disclaimerAccepted === "boolean" ? raw.disclaimerAccepted : Boolean(raw.profile);

  const profileResult = ProfileSchema.safeParse(raw.profile);
  const profile = profileResult.success ? profileResult.data : null;

  const profileDraftResult = ProfileDraftSchema.safeParse(raw.profileDraft);
  const profileDraft = profileDraftResult.success ? profileDraftResult.data : null;

  const rawStep = typeof raw.profileStep === "number" ? raw.profileStep : NaN;
  const profileStep =
    raw.profileStep === null
      ? null
      : Number.isInteger(rawStep)
        ? Math.min(6, Math.max(1, rawStep))
        : 1;

  const themeResult = ThemeModeSchema.safeParse(raw.theme);
  const theme = themeResult.success ? themeResult.data : "system";

  const tabResult = AppTabSchema.safeParse(raw.tab);
  const tab = tabResult.success ? tabResult.data : "today";

  const mobileExerciseId =
    typeof raw.mobileExerciseId === "string" && allowedIds.has(raw.mobileExerciseId)
      ? raw.mobileExerciseId
      : null;

  const viewResult = MobileViewSchema.safeParse(raw.mobileView);
  const rawView = viewResult.success ? viewResult.data : "home";
  const mobileView = rawView === "exercise" && !mobileExerciseId ? "exercise-list" : rawView;

  const activeSession =
    typeof raw.activeSession === "number" &&
    Number.isInteger(raw.activeSession) &&
    raw.activeSession >= 0 &&
    raw.activeSession < 6
      ? raw.activeSession
      : 0;
  const mobileSessionIndex =
    typeof raw.mobileSessionIndex === "number" &&
    Number.isInteger(raw.mobileSessionIndex) &&
    raw.mobileSessionIndex >= 0 &&
    raw.mobileSessionIndex < 6
      ? raw.mobileSessionIndex
      : 0;
  const mobileBodyPartName =
    typeof raw.mobileBodyPartName === "string" ? raw.mobileBodyPartName : null;

  const workoutHistory = Array.isArray(raw.workoutHistory)
    ? raw.workoutHistory
        .map((step) => WorkoutHistoryStepSchema.safeParse(step))
        .filter((res) => res.success)
        .map((res) => ({
          mobileView: res.data.mobileView,
          mobileExerciseId:
            res.data.mobileExerciseId && allowedIds.has(res.data.mobileExerciseId)
              ? res.data.mobileExerciseId
              : null,
        }))
        .slice(-24)
    : [];

  const timerBase =
    typeof raw.timerBase === "number" && Number.isFinite(raw.timerBase) && raw.timerBase >= 0
      ? raw.timerBase
      : 0;
  const timerStartedAt =
    typeof raw.timerStartedAt === "number" &&
    Number.isFinite(raw.timerStartedAt) &&
    raw.timerStartedAt > 0
      ? raw.timerStartedAt
      : null;
  const restEndsAt =
    typeof raw.restEndsAt === "number" && Number.isFinite(raw.restEndsAt) && raw.restEndsAt > 0
      ? raw.restEndsAt
      : null;
  const restTotalSeconds =
    typeof raw.restTotalSeconds === "number" &&
    Number.isFinite(raw.restTotalSeconds) &&
    raw.restTotalSeconds >= 15
      ? Math.min(600, Math.round(raw.restTotalSeconds))
      : 90;
  const restPendingFor: RestPendingTarget | null =
    isRecord(raw.restPendingFor) &&
    typeof raw.restPendingFor.exerciseId === "string" &&
    allowedIds.has(raw.restPendingFor.exerciseId)
      ? {
          exerciseId: raw.restPendingFor.exerciseId,
          setIndex:
            typeof raw.restPendingFor.setIndex === "number" &&
            Number.isInteger(raw.restPendingFor.setIndex)
              ? raw.restPendingFor.setIndex
              : 0,
        }
      : null;

  const trackResult = LevelSchema.safeParse(raw.track);
  const track = trackResult.success ? trackResult.data : "A";

  const planIds = Array.isArray(raw.planIds)
    ? normalizeExerciseIds(raw.planIds, customIds)
    : defaultPlanIds;

  const rawLevels = isRecord(raw.exerciseLevels) ? raw.exerciseLevels : {};
  const exerciseLevels: Record<string, number> = {};
  for (const [exerciseId, level] of Object.entries(rawLevels)) {
    if (
      allowedIds.has(exerciseId) &&
      typeof level === "number" &&
      Number.isInteger(level) &&
      level >= 0 &&
      level <= 5
    ) {
      exerciseLevels[exerciseId] = level;
    }
  }

  const rawEffort = isRecord(raw.effort) ? raw.effort : {};
  const effort: Record<string, EffortRating> = {};
  for (const [exerciseId, val] of Object.entries(rawEffort)) {
    const parsedEffort = EffortRatingSchema.safeParse(val);
    if (allowedIds.has(exerciseId) && parsedEffort.success) {
      effort[exerciseId] = parsedEffort.data;
    }
  }

  const rawSessionPlans = isRecord(raw.sessionPlans) ? raw.sessionPlans : {};
  const sessionPlans: Record<number, string[]> = {};
  for (const [key, list] of Object.entries(rawSessionPlans)) {
    const idx = Number(key);
    if (Number.isInteger(idx) && idx >= 0 && idx < 6 && Array.isArray(list)) {
      sessionPlans[idx] = normalizeExerciseIds(list, customIds);
    }
  }

  const rawOverrides = isRecord(raw.planOverrides) ? raw.planOverrides : {};
  const planOverrides: Record<string, PlanOverride> = {};
  for (const [exerciseId, entry] of Object.entries(rawOverrides)) {
    if (!allowedIds.has(exerciseId) || !isRecord(entry)) continue;
    const setsVal = Number(entry.sets);
    const repsVal = Number(entry.reps);
    const restVal = Number(entry.rest);
    const candidate: PlanOverride = {};
    if (Number.isFinite(setsVal)) candidate.sets = Math.min(6, Math.max(1, Math.round(setsVal)));
    if (Number.isFinite(repsVal)) candidate.reps = Math.min(300, Math.max(1, Math.round(repsVal)));
    if (Number.isFinite(restVal)) candidate.rest = Math.min(300, Math.max(30, Math.round(restVal)));
    const parsedOverride = PlanOverrideSchema.safeParse(candidate);
    if (parsedOverride.success && Object.keys(parsedOverride.data).length) {
      planOverrides[exerciseId] = parsedOverride.data;
    }
  }

  const warmupResult = WarmupSessionSchema.safeParse(raw.warmupSession);
  const warmupSession = warmupResult.success ? warmupResult.data : defaultState.warmupSession;

  const done =
    typeof raw.done === "number" && Number.isInteger(raw.done) && raw.done >= 0 ? raw.done : 0;
  const sets = normalizeSets(raw.sets, customIds);
  const setWeights = normalizeSetWeights(raw.setWeights, customIds);
  const start =
    typeof raw.start === "number" && Number.isFinite(raw.start) && raw.start > 0 ? raw.start : null;
  const activeDurationMs =
    typeof raw.activeDurationMs === "number" &&
    Number.isFinite(raw.activeDurationMs) &&
    raw.activeDurationMs >= 0
      ? raw.activeDurationMs
      : 0;
  const rawLastSetAt =
    typeof raw.lastSetAt === "number" && Number.isFinite(raw.lastSetAt) && raw.lastSetAt > 0
      ? raw.lastSetAt
      : null;
  const lastSetAt = rawLastSetAt ?? (Object.keys(sets).length > 0 ? start : null);

  const log: LogEntry[] = Array.isArray(raw.log)
    ? raw.log
        .map((entry, index) => {
          if (!isRecord(entry)) return null;
          const candidate = {
            ...entry,
            id:
              typeof entry.id === "string" && entry.id ? entry.id : `${entry.d ?? "log"}-${index}`,
            exercises: normalizeExerciseIds(entry.exercises, customIds),
          };
          const parsedEntry = LogEntrySchema.safeParse(candidate);
          return parsedEntry.success ? parsedEntry.data : null;
        })
        .filter((entry): entry is LogEntry => entry !== null)
    : [];

  const bodyWeightLog: BodyWeightEntry[] = Array.isArray(raw.bodyWeightLog)
    ? raw.bodyWeightLog
        .map((entry, index) => {
          if (!isRecord(entry)) return null;
          const candidate = {
            ...entry,
            id:
              typeof entry.id === "string" && entry.id
                ? entry.id
                : `bw-${entry.d ?? "entry"}-${index}`,
          };
          const parsedEntry = BodyWeightEntrySchema.safeParse(candidate);
          return parsedEntry.success ? parsedEntry.data : null;
        })
        .filter((entry): entry is BodyWeightEntry => entry !== null)
        .sort((a, b) => a.d - b.d)
    : [];

  const measurementsLog: BodyMeasurementEntry[] = Array.isArray(raw.measurementsLog)
    ? raw.measurementsLog
        .map((entry, index) => {
          if (!isRecord(entry)) return null;
          const candidate = {
            ...entry,
            id:
              typeof entry.id === "string" && entry.id
                ? entry.id
                : `bm-${entry.d ?? "entry"}-${index}`,
          };
          const parsedEntry = BodyMeasurementEntrySchema.safeParse(candidate);
          return parsedEntry.success ? parsedEntry.data : null;
        })
        .filter((entry): entry is BodyMeasurementEntry => entry !== null)
        .sort((a, b) => a.d - b.d)
    : [];

  return {
    ...defaultState,
    disclaimerAccepted,
    profile,
    profileDraft,
    profileStep,
    theme,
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
    restPendingFor,
    track,
    progressionReady: Boolean(raw.progressionReady),
    planIds,
    sessionPlans,
    planOverrides,
    exerciseLevels,
    effort,
    done,
    sets,
    setWeights,
    log,
    bodyWeightLog,
    customExercises,
    measurementsLog,
    warmupSession,
    start,
    activeDurationMs,
    lastSetAt,
  };
}

export function normalizeLoadedState(parsed: unknown): AppState {
  if (!isRecord(parsed)) return defaultState;
  if (
    typeof parsed._version === "number" &&
    Number.isFinite(parsed._version) &&
    parsed._version > STORAGE_VERSION
  ) {
    return { ...defaultState, _newerVersion: parsed._version };
  }

  const migrated = migrate(parsed);
  const directParse = AppStateSchema.safeParse(migrated);
  if (directParse.success) {
    const data = directParse.data;
    const allowedIds = buildValidIdSet(new Set((data.customExercises || []).map((ex) => ex.id)));
    const fixedView =
      data.mobileView === "exercise" &&
      (!data.mobileExerciseId || !allowedIds.has(data.mobileExerciseId))
        ? "exercise-list"
        : data.mobileView;
    const fixedExerciseId =
      data.mobileExerciseId && allowedIds.has(data.mobileExerciseId) ? data.mobileExerciseId : null;
    const fixedLastSetAt =
      data.lastSetAt ?? (Object.keys(data.sets).length > 0 ? data.start : null);
    if (
      fixedView === data.mobileView &&
      fixedExerciseId === data.mobileExerciseId &&
      fixedLastSetAt === data.lastSetAt
    ) {
      return data;
    }
    return {
      ...data,
      mobileView: fixedView,
      mobileExerciseId: fixedExerciseId,
      lastSetAt: fixedLastSetAt,
    };
  }

  return recoverStateFields(migrated);
}

export interface LocalBackupEntry {
  key: string;
  timestamp: number;
  raw: string;
}

export function listCorruptBackups(): LocalBackupEntry[] {
  const entries: LocalBackupEntry[] = [];
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith(BACKUP_PREFIX)) continue;
      const raw = localStorage.getItem(key);
      if (typeof raw !== "string" || !raw.length) continue;
      const ts = Number(key.slice(BACKUP_PREFIX.length)) || 0;
      entries.push({ key, timestamp: ts, raw });
    }
  } catch {
    return [];
  }
  return entries.sort((a, b) => b.timestamp - a.timestamp);
}

export function pruneCorruptBackups(maxKeep: number = MAX_CORRUPT_BACKUPS): void {
  try {
    const entries = listCorruptBackups();
    for (const entry of entries.slice(maxKeep)) {
      localStorage.removeItem(entry.key);
    }
  } catch {
    // Ignore storage errors when pruning old backups
  }
}

export function saveRecoveryBackup(raw: string): void {
  if (typeof raw !== "string" || !raw.length) return;
  try {
    localStorage.setItem(`${BACKUP_PREFIX}${Date.now()}`, raw);
    pruneCorruptBackups(MAX_CORRUPT_BACKUPS);
  } catch {
    // Ignore storage errors when preserving backup
  }
}

export function deleteCorruptBackup(key: string): void {
  if (!key.startsWith(BACKUP_PREFIX)) return;
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

export function loadState(): AppState {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return { ...defaultState, theme: resolveThemePreference(undefined) };
    const parsed: unknown = JSON.parse(raw);
    // Validate the parsed structure before proceeding
    if (!isRecord(parsed)) {
      return { ...defaultState, theme: resolveThemePreference(undefined) };
    }
    const normalized = normalizeLoadedState(parsed);
    const theme = resolveThemePreference(isRecord(parsed) ? parsed.theme : undefined);
    syncThemeInLocalSnapshot(theme);
    // Final validation of the normalized state
    const finalState = {
      ...normalized,
      theme,
    };
    return finalState;
  } catch {
    if (typeof raw === "string" && raw.length > 0) {
      saveRecoveryBackup(raw);
    }
    return { ...defaultState, theme: resolveThemePreference(undefined) };
  }
}

function syncThemeInLocalSnapshot(theme: ThemeMode): void {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return;
    if (typeof parsed._version === "number" && parsed._version > STORAGE_VERSION) return;
    if (parsed.theme === theme) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...parsed, theme }));
  } catch {
    // Keep unreadable or future-version storage untouched.
  }
}

/** htf-theme is the synchronous preference; AppState.theme remains its database/backup mirror. */
export function resolveThemePreference(storedTheme: unknown): ThemeMode {
  const bootTheme = readBootThemePreference();
  if (bootTheme) return bootTheme;
  const result = ThemeModeSchema.safeParse(storedTheme);
  return result.success ? result.data : "system";
}

function readBootThemePreference(): ThemeMode | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const result = ThemeModeSchema.safeParse(localStorage.getItem(THEME_STORAGE_KEY));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export function parseImportedState(rawText: string): { state?: AppState; error?: string } {
  try {
    const parsed: unknown = JSON.parse(rawText);
    if (!isRecord(parsed) || !isRecord(parsed.profile)) {
      return { error: "Backup file is missing a valid HTF profile." };
    }
    const normalized = normalizeLoadedState(parsed);
    if (normalized._newerVersion) {
      return { error: "Backup was created by a newer version of HTF." };
    }
    if (!normalized.profile) {
      return { error: "Backup file is missing a valid HTF profile." };
    }
    return { state: normalized };
  } catch {
    return { error: "Could not read backup JSON file." };
  }
}
