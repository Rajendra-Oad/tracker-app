import Dexie, { type Table } from "dexie";
import {
  BACKUP_PREFIX,
  defaultState,
  LEGACY_STORAGE_KEY,
  MAX_CORRUPT_BACKUPS,
  normalizeLoadedState,
  resolveThemePreference,
  saveRecoveryBackup,
  STORAGE_KEY,
  STORAGE_VERSION,
  THEME_STORAGE_KEY,
  type LocalBackupEntry,
} from "../app/appState";
import type { AppState, BodyMeasurementEntry, BodyWeightEntry, Exercise, LogEntry } from "../types";

export { THEME_STORAGE_KEY };
export const BOOT_META_STORAGE_KEY = "htf-boot-meta";

export interface AppMetaRecord {
  key: string;
  value: unknown;
}

export type StoredLogEntry = LogEntry & { id: string };

class HtfDatabase extends Dexie {
  meta!: Table<AppMetaRecord, string>;
  workouts!: Table<StoredLogEntry, string>;
  bodyWeights!: Table<BodyWeightEntry, string>;
  recoveryBackups!: Table<LocalBackupEntry, string>;
  customExercises!: Table<Exercise, string>;
  measurements!: Table<BodyMeasurementEntry, string>;

  constructor() {
    super("htf-db");
    this.version(1).stores({
      meta: "key",
      workouts: "id, d, kind, session",
      bodyWeights: "id, d",
      recoveryBackups: "key, timestamp",
    });
    this.version(2).stores({
      meta: "key",
      workouts: "id, d, kind, session",
      bodyWeights: "id, d",
      recoveryBackups: "key, timestamp",
      customExercises: "id, category, equipment",
      measurements: "id, d",
    });
  }
}

let dbInstance: HtfDatabase | null = null;
const lastPersistedCollections: {
  log: LogEntry[] | null;
  bodyWeightLog: BodyWeightEntry[] | null;
  customExercises: Exercise[] | null;
  measurementsLog: BodyMeasurementEntry[] | null;
} = {
  log: null,
  bodyWeightLog: null,
  customExercises: null,
  measurementsLog: null,
};

export function isIndexedDbAvailable(): boolean {
  try {
    return typeof indexedDB !== "undefined";
  } catch {
    return false;
  }
}

export function getHtfDb(): HtfDatabase | null {
  if (!isIndexedDbAvailable()) return null;
  if (!dbInstance) {
    dbInstance = new HtfDatabase();
  }
  return dbInstance;
}

function stripLargeCollections(state: AppState): Omit<
  AppState,
  "log" | "bodyWeightLog" | "customExercises" | "measurementsLog"
> & {
  _version: number;
} {
  const {
    log: _log,
    bodyWeightLog: _bw,
    customExercises: _ce,
    measurementsLog: _ml,
    ...core
  } = state;
  return { ...core, _version: STORAGE_VERSION };
}

function normalizeWorkoutsForDb(log: LogEntry[]): StoredLogEntry[] {
  return log.map((entry, index) => ({
    ...entry,
    id: typeof entry.id === "string" && entry.id.trim() ? entry.id : `${entry.d}-${index}`,
  }));
}

export function writeBootFlags(state: Pick<AppState, "theme" | "profile" | "tab">): void {
  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    const preference = state.theme || "system";
    window.localStorage.setItem(THEME_STORAGE_KEY, preference);
    const storedState = window.localStorage.getItem(STORAGE_KEY);
    if (storedState) {
      try {
        const parsed: unknown = JSON.parse(storedState);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return;
        const snapshot = parsed as Record<string, unknown>;
        const version = snapshot._version;
        if (typeof version === "number" && version > STORAGE_VERSION) return;
        if (snapshot.theme !== preference) {
          window.localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify({ ...snapshot, theme: preference }),
          );
        }
      } catch {
        // Keep malformed state intact for the recovery flow.
      }
    }
    window.localStorage.setItem(
      BOOT_META_STORAGE_KEY,
      JSON.stringify({
        hasProfile: Boolean(state.profile),
        initialTab: state.tab || "today",
      }),
    );
  } catch {
    // Ignore storage quota/privacy mode errors
  }
}

export function readBootMeta(): { hasProfile: boolean; initialTab: "today" | "plan" | "progress" } {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const rawMeta = window.localStorage.getItem(BOOT_META_STORAGE_KEY);
      if (rawMeta) {
        const parsed = JSON.parse(rawMeta) as {
          hasProfile?: unknown;
          initialTab?: unknown;
        };
        const tab =
          parsed.initialTab === "plan" || parsed.initialTab === "progress"
            ? parsed.initialTab
            : "today";
        return { hasProfile: Boolean(parsed.hasProfile), initialTab: tab };
      }
      const legacyRaw =
        window.localStorage.getItem(STORAGE_KEY) || window.localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacyRaw) {
        const parsed = JSON.parse(legacyRaw) as { profile?: unknown; tab?: unknown };
        const tab = parsed.tab === "plan" || parsed.tab === "progress" ? parsed.tab : "today";
        return { hasProfile: Boolean(parsed.profile), initialTab: tab };
      }
    }
  } catch {
    // Ignore parse errors
  }
  return { hasProfile: false, initialTab: "today" };
}

export async function persistAppStateToDb(state: AppState): Promise<void> {
  if (state?._newerVersion) return;
  writeBootFlags(state);
  const db = getHtfDb();
  if (!db) {
    // Fallback to localStorage when IndexedDB is unavailable
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, _version: STORAGE_VERSION }));
    return;
  }

  const core = stripLargeCollections(state);
  const rawLog = state.log || [];
  const rawBodyWeights = state.bodyWeightLog || [];
  const rawCustom = state.customExercises || [];
  const rawMeasurements = state.measurementsLog || [];

  const logChanged = rawLog !== lastPersistedCollections.log;
  const bwChanged = rawBodyWeights !== lastPersistedCollections.bodyWeightLog;
  const customChanged = rawCustom !== lastPersistedCollections.customExercises;
  const measurementsChanged = rawMeasurements !== lastPersistedCollections.measurementsLog;

  await db.transaction(
    "rw",
    [db.meta, db.workouts, db.bodyWeights, db.customExercises, db.measurements],
    async () => {
      await db.meta.put({ key: "appCore", value: core });
      if (logChanged) {
        const workouts = normalizeWorkoutsForDb(rawLog);
        await db.workouts.clear();
        if (workouts.length > 0) await db.workouts.bulkPut(workouts);
        lastPersistedCollections.log = rawLog;
      }
      if (bwChanged) {
        await db.bodyWeights.clear();
        if (rawBodyWeights.length > 0) await db.bodyWeights.bulkPut(rawBodyWeights);
        lastPersistedCollections.bodyWeightLog = rawBodyWeights;
      }
      if (customChanged) {
        await db.customExercises.clear();
        if (rawCustom.length > 0) await db.customExercises.bulkPut(rawCustom);
        lastPersistedCollections.customExercises = rawCustom;
      }
      if (measurementsChanged) {
        await db.measurements.clear();
        if (rawMeasurements.length > 0) await db.measurements.bulkPut(rawMeasurements);
        lastPersistedCollections.measurementsLog = rawMeasurements;
      }
    },
  );
}

function readLegacyLocalStorageRaw(): string | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    return (
      window.localStorage.getItem(STORAGE_KEY) || window.localStorage.getItem(LEGACY_STORAGE_KEY)
    );
  } catch {
    return null;
  }
}

function clearLegacyLocalStorageKeys(): void {
  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export async function hydrateAppStateFromDb(): Promise<AppState | null> {
  const db = getHtfDb();
  if (!db) return null;

  const legacyRaw = readLegacyLocalStorageRaw();
  if (legacyRaw) {
    try {
      const parsed: unknown = JSON.parse(legacyRaw);
      const normalized = normalizeLoadedState(parsed);
      const migrated = {
        ...normalized,
        theme: resolveThemePreference(normalized.theme),
      };
      if (migrated._newerVersion) {
        return migrated;
      }
      await persistAppStateToDb(migrated);
      clearLegacyLocalStorageKeys();
      return migrated;
    } catch {
      saveRecoveryBackup(legacyRaw);
      clearLegacyLocalStorageKeys();
      return defaultState;
    }
  }

  const [coreRecord, workouts, bodyWeights, customExercises, measurements] = await Promise.all([
    db.meta.get("appCore"),
    db.workouts.orderBy("d").toArray(),
    db.bodyWeights.orderBy("d").toArray(),
    db.customExercises.toArray(),
    db.measurements.orderBy("d").toArray(),
  ]);

  if (!coreRecord || !coreRecord.value || typeof coreRecord.value !== "object") {
    return null;
  }

  const combined = {
    ...(coreRecord.value as Record<string, unknown>),
    log: workouts,
    bodyWeightLog: bodyWeights,
    customExercises,
    measurementsLog: measurements,
  };
  const normalized = normalizeLoadedState(combined);
  const hydrated = { ...normalized, theme: resolveThemePreference(normalized.theme) };
  writeBootFlags(hydrated);
  return hydrated;
}

export async function saveRecoveryBackupToDb(raw: string): Promise<void> {
  if (typeof raw !== "string" || !raw.length) return;
  const db = getHtfDb();
  if (!db) {
    saveRecoveryBackup(raw);
    return;
  }
  const timestamp = Date.now();
  const entry: LocalBackupEntry = {
    key: `${BACKUP_PREFIX}${timestamp}`,
    timestamp,
    raw,
  };
  await db.transaction("rw", db.recoveryBackups, async () => {
    await db.recoveryBackups.put(entry);
    const all = await db.recoveryBackups.orderBy("timestamp").reverse().toArray();
    const toDelete = all.slice(MAX_CORRUPT_BACKUPS).map((item) => item.key);
    if (toDelete.length > 0) {
      await db.recoveryBackups.bulkDelete(toDelete);
    }
  });
}

export async function listRecoveryBackupsFromDb(): Promise<LocalBackupEntry[]> {
  const db = getHtfDb();
  if (!db) return [];
  return db.recoveryBackups.orderBy("timestamp").reverse().toArray();
}

export async function deleteRecoveryBackupFromDb(key: string): Promise<void> {
  if (!key.startsWith(BACKUP_PREFIX)) return;
  const db = getHtfDb();
  if (!db) return;
  await db.recoveryBackups.delete(key);
}

export async function clearAppDb(): Promise<void> {
  lastPersistedCollections.log = null;
  lastPersistedCollections.bodyWeightLog = null;
  lastPersistedCollections.customExercises = null;
  lastPersistedCollections.measurementsLog = null;
  const db = getHtfDb();
  if (db) {
    await db.transaction(
      "rw",
      [
        db.meta,
        db.workouts,
        db.bodyWeights,
        db.recoveryBackups,
        db.customExercises,
        db.measurements,
      ],
      async () => {
        await db.meta.clear();
        await db.workouts.clear();
        await db.bodyWeights.clear();
        await db.recoveryBackups.clear();
        await db.customExercises.clear();
        await db.measurements.clear();
      },
    );
  }
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.removeItem(STORAGE_KEY);
      window.localStorage.removeItem(LEGACY_STORAGE_KEY);
      window.localStorage.removeItem(THEME_STORAGE_KEY);
      window.localStorage.removeItem(BOOT_META_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export async function resetNavigationInDb(): Promise<void> {
  const db = getHtfDb();
  if (!db) return;
  const coreRecord = await db.meta.get("appCore");
  if (coreRecord && coreRecord.value && typeof coreRecord.value === "object") {
    await db.meta.put({
      key: "appCore",
      value: {
        ...(coreRecord.value as Record<string, unknown>),
        tab: "today",
        mobileView: "home",
        mobileExerciseId: null,
      },
    });
  }
}
