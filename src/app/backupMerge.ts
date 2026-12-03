import type { AppState, BodyMeasurementEntry, BodyWeightEntry, Exercise, LogEntry } from "../types";

export const MAX_BACKUP_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export interface BackupDiffSummary {
  incomingName: string;
  incomingWorkouts: number;
  newWorkouts: number;
  duplicateWorkouts: number;
  incomingWeights: number;
  newWeights: number;
  duplicateWeights: number;
}

function getLogEntryKey(entry: LogEntry): string {
  if (typeof entry.id === "string" && entry.id.trim()) {
    return `id:${entry.id.trim()}`;
  }
  return `ts:${entry.d}:${entry.kind}:${entry.session ?? "none"}`;
}

function getBodyWeightKey(entry: BodyWeightEntry): string {
  if (typeof entry.id === "string" && entry.id.trim()) {
    return `id:${entry.id.trim()}`;
  }
  return `ts:${entry.d}:${entry.weight}`;
}

export function summarizeBackupDiff(
  currentState: AppState,
  incomingState: AppState,
): BackupDiffSummary {
  const existingLogKeys = new Set((currentState.log || []).map(getLogEntryKey));
  const incomingLogs = incomingState.log || [];
  let newWorkouts = 0;
  for (const entry of incomingLogs) {
    if (!existingLogKeys.has(getLogEntryKey(entry))) {
      newWorkouts += 1;
    }
  }

  const existingWeightKeys = new Set((currentState.bodyWeightLog || []).map(getBodyWeightKey));
  const incomingWeights = incomingState.bodyWeightLog || [];
  let newWeights = 0;
  for (const entry of incomingWeights) {
    if (!existingWeightKeys.has(getBodyWeightKey(entry))) {
      newWeights += 1;
    }
  }

  return {
    incomingName: incomingState.profile?.name || "HTF User",
    incomingWorkouts: incomingLogs.length,
    newWorkouts,
    duplicateWorkouts: incomingLogs.length - newWorkouts,
    incomingWeights: incomingWeights.length,
    newWeights,
    duplicateWeights: incomingWeights.length - newWeights,
  };
}

export function mergeImportedState(currentState: AppState, incomingState: AppState): AppState {
  const logMap = new Map<string, LogEntry>();
  for (const entry of currentState.log || []) {
    logMap.set(getLogEntryKey(entry), entry);
  }
  for (const entry of incomingState.log || []) {
    const key = getLogEntryKey(entry);
    if (!logMap.has(key)) {
      logMap.set(key, entry);
    }
  }
  const mergedLog = [...logMap.values()].sort((a, b) => a.d - b.d);

  const weightMap = new Map<string, BodyWeightEntry>();
  for (const entry of currentState.bodyWeightLog || []) {
    weightMap.set(getBodyWeightKey(entry), entry);
  }
  for (const entry of incomingState.bodyWeightLog || []) {
    const key = getBodyWeightKey(entry);
    if (!weightMap.has(key)) {
      weightMap.set(key, entry);
    }
  }
  const mergedBodyWeightLog = [...weightMap.values()].sort((a, b) => a.d - b.d);

  const mergedExerciseLevels: Record<string, number> = {
    ...(incomingState.exerciseLevels || {}),
  };
  for (const [exerciseId, level] of Object.entries(currentState.exerciseLevels || {})) {
    const prev = mergedExerciseLevels[exerciseId];
    mergedExerciseLevels[exerciseId] = typeof prev === "number" ? Math.max(prev, level) : level;
  }

  const baseProfile = currentState.profile || incomingState.profile;
  const latestWeight = mergedBodyWeightLog[mergedBodyWeightLog.length - 1];
  const mergedProfile =
    baseProfile && latestWeight
      ? { ...baseProfile, weight: Math.round(latestWeight.weight * 10) / 10 }
      : baseProfile;

  const customExerciseMap = new Map<string, Exercise>();
  for (const ex of incomingState.customExercises || []) {
    customExerciseMap.set(ex.id, ex);
  }
  for (const ex of currentState.customExercises || []) {
    customExerciseMap.set(ex.id, ex);
  }
  const mergedCustomExercises = [...customExerciseMap.values()];

  const measurementMap = new Map<string, BodyMeasurementEntry>();
  for (const entry of currentState.measurementsLog || []) {
    measurementMap.set(entry.id, entry);
  }
  for (const entry of incomingState.measurementsLog || []) {
    if (!measurementMap.has(entry.id)) {
      measurementMap.set(entry.id, entry);
    }
  }
  const mergedMeasurementsLog = [...measurementMap.values()].sort((a, b) => a.d - b.d);

  return {
    ...currentState,
    disclaimerAccepted: currentState.disclaimerAccepted || incomingState.disclaimerAccepted,
    profile: mergedProfile,
    sessionPlans: {
      ...(incomingState.sessionPlans || {}),
      ...(currentState.sessionPlans || {}),
    },
    planOverrides: {
      ...(incomingState.planOverrides || {}),
      ...(currentState.planOverrides || {}),
    },
    exerciseLevels: mergedExerciseLevels,
    log: mergedLog,
    bodyWeightLog: mergedBodyWeightLog,
    customExercises: mergedCustomExercises,
    measurementsLog: mergedMeasurementsLog,
  };
}
