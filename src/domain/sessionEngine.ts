import { defaultState } from "../app/appState";
import { EXERCISES } from "../data/training";
import {
  exercisesForBodyPart,
  getWeekNumber,
  getWeeklyStreak,
  isTimedExercise,
  parseUpperTargetReps,
  startOfWeek,
} from "../features/dashboard/utils/dashboardUtils";
import {
  applyPlanOverride,
  buildExercisesForIds,
  buildPersonalizedSessionPlans,
  computeActiveDurationMs,
  getPlanWeek,
  getSessionPlanIds,
  MAX_SET_GAP_MS,
  seedExerciseLevelsForTrack,
} from "../features/workout/utils/workoutSession";
import type {
  AppAction,
  AppState,
  Exercise,
  LogEntry,
  ProgressionSuggestion,
  ResolvedExercise,
  UndoSetSnapshot,
  WorkoutHistoryStep,
  WorkoutSummaryData,
} from "../types";

function getBodyPartForState(state: AppState): Exercise[] | null {
  if (!state?.mobileBodyPartName) return null;
  const targetName = state.mobileBodyPartName;
  return exercisesForBodyPart({
    name: targetName,
    keywords: [targetName.toLowerCase()],
  });
}

function resolveSessionExercises(
  state: AppState,
  providedExercises?: Exercise[],
): ResolvedExercise[] {
  const weekNumber = getPlanWeek(state);
  if (Array.isArray(providedExercises)) {
    return providedExercises
      .map((item) => applyPlanOverride(item, state.planOverrides, state.exerciseLevels, weekNumber))
      .filter((item): item is ResolvedExercise => Boolean(item));
  }
  const sessionIndex = Number.isInteger(state.mobileSessionIndex) ? state.mobileSessionIndex : 0;
  const rawList: Exercise[] = state.mobileBodyPartName
    ? getBodyPartForState(state) || []
    : buildExercisesForIds(
        getSessionPlanIds(state, sessionIndex),
        state.planOverrides,
        state.exerciseLevels,
        weekNumber,
        state.customExercises || [],
      );
  return rawList
    .map((item: Exercise) =>
      applyPlanOverride(item, state.planOverrides, state.exerciseLevels, weekNumber),
    )
    .filter((item: ResolvedExercise | null | undefined): item is ResolvedExercise => Boolean(item));
}

export function startWorkoutState(state: AppState, patch: Partial<AppState> = {}): AppState {
  return {
    ...state,
    start: null,
    activeDurationMs: 0,
    lastSetAt: null,
    done: state.done || 0,
    tab: "today",
    sets: {},
    setWeights: {},
    effort: {},
    mobileExerciseId: null,
    workoutHistory: [{ mobileView: "home", mobileExerciseId: null }],
    timerBase: 0,
    timerStartedAt: null,
    restEndsAt: null,
    restPendingFor: null,
    warmupSession: { ...defaultState.warmupSession },
    mobileView: "exercise-list",
    ...patch,
  };
}

export function discardWorkoutState(state: AppState): AppState {
  return {
    ...state,
    start: null,
    activeDurationMs: 0,
    lastSetAt: null,
    sets: {},
    setWeights: {},
    effort: {},
    mobileView: "home",
    mobileBodyPartName: null,
    mobileExerciseId: null,
    workoutHistory: [],
    timerBase: 0,
    timerStartedAt: null,
    restEndsAt: null,
    restPendingFor: null,
    warmupSession: { ...defaultState.warmupSession },
  };
}

export interface CompleteMobileSetOptions {
  exerciseId: string;
  setIndex?: number;
  repsValue: number;
  weightValue?: number;
  sessionExercises?: Exercise[];
  now?: number;
}

export function completeMobileSet(
  state: AppState,
  {
    exerciseId,
    setIndex,
    repsValue,
    weightValue,
    sessionExercises,
    now = Date.now(),
  }: CompleteMobileSetOptions,
): { state: AppState; loggedSet: UndoSetSnapshot | null } {
  const catalog = state.customExercises?.length
    ? [...EXERCISES, ...state.customExercises]
    : EXERCISES;
  const rawExercise = exerciseId ? catalog.find((item) => item.id === exerciseId) : null;
  if (!rawExercise) return { state, loggedSet: null };

  const weekNumber = getPlanWeek(state, now);
  // Ensure fresh state is passed to applyPlanOverride for consistency
  const activeExercise = applyPlanOverride(
    rawExercise,
    state.planOverrides || {},
    state.exerciseLevels || {},
    weekNumber,
  );
  const totalSets = activeExercise?.setsCount || 3;
  const currentSetIndex =
    typeof setIndex === "number" && Number.isInteger(setIndex)
      ? setIndex
      : (Array.from({ length: totalSets }, (_, idx) => idx).find(
          (idx) => !state.sets?.[`${exerciseId}-${idx}`],
        ) ?? totalSets);

  if (currentSetIndex < 0 || currentSetIndex >= totalSets) {
    return { state, loggedSet: null };
  }

  const key = `${exerciseId}-${currentSetIndex}`;
  const nextSet = currentSetIndex + 1;
  const restSec = activeExercise?.restSeconds || 90;
  const restMs = restSec * 1000;
  const exercisesInSession = resolveSessionExercises(state, sessionExercises);
  const gapMs = state.lastSetAt ? Math.min(MAX_SET_GAP_MS, Math.max(0, now - state.lastSetAt)) : 0;
  const nextSets = { ...(state.sets || {}), [key]: repsValue };
  const normalizedWeight =
    typeof weightValue === "number" && Number.isFinite(weightValue) && weightValue > 0
      ? Math.round(weightValue * 10) / 10
      : 0;
  const nextSetWeights = { ...(state.setWeights || {}) };
  if (normalizedWeight > 0) {
    nextSetWeights[key] = normalizedWeight;
  } else {
    delete nextSetWeights[key];
  }
  const isExerciseDone = (item: ResolvedExercise) => {
    const count = item.setsCount || 3;
    return Array.from({ length: count }, (_, idx) => idx).every(
      (idx) => Number(nextSets[`${item.id}-${idx}`]) > 0,
    );
  };
  const hasNextExercise = exercisesInSession.some(
    (item) => item.id !== exerciseId && !isExerciseDone(item),
  );
  const shouldStartRest = nextSet < totalSets || hasNextExercise;

  const weightUnitLabel = state.profile?.weightUnit === "lbs" ? "lbs" : "kg";
  const undoSnapshot: UndoSetSnapshot = {
    key,
    label:
      normalizedWeight > 0
        ? `Logged Set ${currentSetIndex + 1} (${repsValue} × ${normalizedWeight} ${weightUnitLabel})`
        : `Logged Set ${currentSetIndex + 1} (${repsValue})`,
    prevStart: state.start || null,
    prevActiveDurationMs: state.activeDurationMs || 0,
    prevLastSetAt: state.lastSetAt || null,
  };

  return {
    state: {
      ...state,
      start: state.start || now,
      activeDurationMs: (state.activeDurationMs || 0) + gapMs,
      lastSetAt: now,
      sets: nextSets,
      setWeights: nextSetWeights,
      timerBase: 0,
      timerStartedAt: null,
      restTotalSeconds: restSec,
      restEndsAt: shouldStartRest ? now + restMs : null,
      restPendingFor: shouldStartRest ? { exerciseId, setIndex: nextSet } : null,
    },
    loggedSet: undoSnapshot,
  };
}

export function undoLoggedSet(
  state: AppState,
  undoSnapshot: UndoSetSnapshot | null | undefined,
): AppState {
  if (!undoSnapshot?.key) return state;
  const nextSets = { ...(state.sets || {}) };
  delete nextSets[undoSnapshot.key];
  const nextSetWeights = { ...(state.setWeights || {}) };
  delete nextSetWeights[undoSnapshot.key];
  const hasRemaining = Object.keys(nextSets).length > 0;
  return {
    ...state,
    start: hasRemaining ? undoSnapshot.prevStart : null,
    activeDurationMs: hasRemaining ? undoSnapshot.prevActiveDurationMs || 0 : 0,
    lastSetAt: hasRemaining ? undoSnapshot.prevLastSetAt : null,
    sets: nextSets,
    setWeights: nextSetWeights,
    restEndsAt: null,
    restPendingFor: null,
  };
}

export function finishSession(
  state: AppState,
  { completedAt = Date.now(), id }: { completedAt?: number; id?: string } = {},
): { state: AppState; summary: WorkoutSummaryData | null } {
  const setsMap = state.sets || {};
  const setKeys = Object.keys(setsMap);
  if (!setKeys.length) {
    return { state: discardWorkoutState(state), summary: null };
  }

  const completedSets = setKeys.length;
  const totalReps = Object.values(setsMap).reduce((sum, val) => sum + (Number(val) || 0), 0);
  const durationMs = computeActiveDurationMs(state, completedAt);
  const exerciseIds = [...new Set(setKeys.map((key) => key.replace(/-\d+$/, "")))];
  const catalog = state.customExercises?.length
    ? [...EXERCISES, ...state.customExercises]
    : EXERCISES;

  // Validate that exercise IDs exist in the current catalog before processing
  const validExerciseIds = exerciseIds.filter((exId) => {
    return catalog.some((exercise) => exercise.id === exId);
  });

  const muscles = [
    ...new Set(
      validExerciseIds.flatMap(
        (exId) => catalog.find((exercise) => exercise.id === exId)?.muscles || [],
      ),
    ),
  ];
  const weekNumber = getPlanWeek(state, completedAt);
  const setWeightsMap = state.setWeights || {};
  const exerciseSets: Record<string, number[]> = {};
  const exerciseSetWeights: Record<string, number[]> = {};
  const prs: string[] = [];
  const progressionSuggestions: ProgressionSuggestion[] = [];

  validExerciseIds.forEach((exId) => {
    const rawExercise = catalog.find((item) => item.id === exId);
    const exercise = applyPlanOverride(
      rawExercise,
      state.planOverrides,
      state.exerciseLevels,
      weekNumber,
    );
    const count = exercise?.setsCount || 3;
    const loggedVals = Array.from({ length: count }, (_, idx) =>
      Number(setsMap[`${exId}-${idx}`]),
    ).filter((val) => val > 0);
    exerciseSets[exId] = loggedVals;
    const loggedWeights = Array.from({ length: count }, (_, idx) =>
      Number(setsMap[`${exId}-${idx}`]) > 0 ? Number(setWeightsMap[`${exId}-${idx}`]) || 0 : -1,
    ).filter((val) => val >= 0);
    if (loggedWeights.some((val) => val > 0)) {
      exerciseSetWeights[exId] = loggedWeights;
    }

    if (loggedVals.length > 0 && rawExercise && exercise) {
      const bestToday = Math.max(...loggedVals);
      const priorBest = (state.log || []).reduce((maxVal, entry) => {
        const histSets = entry.exerciseSets?.[exId];
        if (!Array.isArray(histSets) || !histSets.length) return maxVal;
        return Math.max(maxVal, ...histSets.map((v) => Number(v) || 0));
      }, 0);
      if ((state.log || []).length > 0 && bestToday > priorBest) {
        prs.push(`${rawExercise.name}: ${bestToday}${isTimedExercise(exercise) ? "s" : " reps"}`);
      }

      const positiveWeights = loggedWeights.filter((w) => w > 0);
      if (positiveWeights.length > 0) {
        const bestWeightToday = Math.max(...positiveWeights);
        const priorBestWeight = (state.log || []).reduce((maxW, entry) => {
          const histW = entry.exerciseSetWeights?.[exId];
          if (!Array.isArray(histW) || !histW.length) return maxW;
          return Math.max(maxW, ...histW.map((v) => Number(v) || 0));
        }, 0);
        if ((state.log || []).length > 0 && bestWeightToday > priorBestWeight) {
          const unitLabel = state.profile?.weightUnit === "lbs" ? "lbs" : "kg";
          prs.push(`${rawExercise.name}: ${bestWeightToday} ${unitLabel} PR`);
        }
      }

      const upperTarget = parseUpperTargetReps(exercise.target);
      if (
        loggedVals.length >= count &&
        loggedVals.every((val) => val >= upperTarget) &&
        exercise.variant?.hasHarder &&
        exercise.variant.nextHarder
      ) {
        progressionSuggestions.push({
          exerciseId: exId,
          name: rawExercise.name,
          nextLevel: exercise.variant.level + 1,
          nextVariation: exercise.variant.nextHarder.variation,
          nextTarget: exercise.variant.nextHarder.target,
        });
      }
    }
  });

  const hitAllTargets =
    exerciseIds.length > 0 &&
    exerciseIds.every((exId) => {
      const rawExercise = catalog.find((item) => item.id === exId);
      const exercise = applyPlanOverride(
        rawExercise,
        state.planOverrides,
        state.exerciseLevels,
        weekNumber,
      );
      const upperTarget = parseUpperTargetReps(exercise?.target);
      const count = exercise?.setsCount || 3;
      return Array.from({ length: count }, (_, idx) => idx).every(
        (idx) => Number(setsMap[`${exId}-${idx}`]) >= upperTarget,
      );
    });

  const sessionTarget = Math.min(6, Math.max(3, Number(state.profile?.frequency) || 3));
  const activeSession = Number.isInteger(state.activeSession) ? state.activeSession : 0;
  const canAdvance = hitAllTargets && state.track !== "D";
  const isBodyPartSession = Boolean(state.mobileBodyPartName);
  const workoutLabel = isBodyPartSession
    ? `${state.mobileBodyPartName} workout`
    : `Session ${activeSession + 1}`;
  const existingLog = Array.isArray(state.log) ? state.log : [];
  const entry: LogEntry = {
    id: id || `${completedAt}-${Math.random().toString(36).slice(2, 8)}`,
    d: completedAt,
    w: getWeekNumber(state.profile?.planStartedAt || existingLog[0]?.d || completedAt),
    kind: isBodyPartSession ? "body-part" : "planned",
    bodyPart: state.mobileBodyPartName || null,
    session: isBodyPartSession ? null : activeSession,
    dur: durationMs,
    sets: completedSets,
    reps: totalReps,
    exercises: exerciseIds,
    exerciseSets,
    ...(Object.keys(exerciseSetWeights).length > 0 ? { exerciseSetWeights } : {}),
    effort: { ...(state.effort || {}) },
    muscles,
  };
  const nextLog = [...existingLog, entry];

  const nextState: AppState = {
    ...discardWorkoutState(state),
    log: nextLog,
    progressionReady: canAdvance ? true : state.progressionReady,
    done: isBodyPartSession ? state.done || 0 : Math.min(sessionTarget, (state.done || 0) + 1),
  };

  return {
    state: nextState,
    summary: {
      sessionNumber: activeSession + 1,
      workoutLabel,
      sets: completedSets,
      reps: totalReps,
      durationSeconds: Math.round(durationMs / 1000),
      muscles,
      prs,
      progressionSuggestions,
      streak: getWeeklyStreak(nextLog),
      canAdvance,
    },
  };
}

export function getNextOpenSessionIndex(state: AppState, now: Date = new Date()): number {
  const sessionTarget = Math.min(6, Math.max(3, Number(state.profile?.frequency) || 3));
  const weekStart = startOfWeek(now);
  const plannedWeekLogs = (state.log || []).filter(
    (entry) => new Date(entry.d) >= weekStart && entry.kind !== "body-part",
  );
  return (
    Array.from({ length: sessionTarget }, (_, index) => index).find(
      (index) => !plannedWeekLogs.some((entry) => entry.session === index),
    ) ?? 0
  );
}

export function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case "ACCEPT_DISCLAIMER":
      return state.disclaimerAccepted ? state : { ...state, disclaimerAccepted: true };

    case "SET_TAB":
      return state.tab === action.tab ? state : { ...state, tab: action.tab };

    case "SET_THEME":
      return state.theme === action.theme ? state : { ...state, theme: action.theme };

    case "HISTORY_NAVIGATE": {
      const screenState = action.screenState;
      // A history entry can predate the first set. Only an explicit switch,
      // finish or discard can change which workout owns the logged sets.
      const hasWorkout = Boolean(
        state.start || Object.values(state.sets).some((value) => value > 0),
      );
      const workout = hasWorkout ? state : screenState;
      const sessionIndex = workout?.mobileSessionIndex;
      const activeSession = workout?.activeSession;
      const bodyPartName = workout?.mobileBodyPartName;
      const exerciseId = screenState?.mobileExerciseId;
      return {
        ...state,
        tab: action.tab,
        mobileView: action.mobileView,
        mobileSessionIndex:
          typeof sessionIndex === "number" &&
          Number.isInteger(sessionIndex) &&
          sessionIndex >= 0 &&
          sessionIndex < 6
            ? sessionIndex
            : state.mobileSessionIndex,
        activeSession:
          typeof activeSession === "number" &&
          Number.isInteger(activeSession) &&
          activeSession >= 0 &&
          activeSession < 6
            ? activeSession
            : state.activeSession,
        mobileBodyPartName:
          bodyPartName === null || typeof bodyPartName === "string"
            ? bodyPartName
            : state.mobileBodyPartName,
        mobileExerciseId:
          exerciseId === null || typeof exerciseId === "string"
            ? exerciseId
            : state.mobileExerciseId,
        timerStartedAt: null,
      };
    }

    case "PAUSE_ACTIVE_HOLD": {
      if (!state.timerStartedAt) return state;
      const currentEx = state.mobileExerciseId
        ? EXERCISES.find((item) => item.id === state.mobileExerciseId)
        : null;
      if (!isTimedExercise(currentEx)) return state;
      const elapsedNow =
        (state.timerBase || 0) +
        Math.max(0, Math.floor((action.now - state.timerStartedAt) / 1000));
      return { ...state, timerBase: elapsedNow, timerStartedAt: null };
    }

    case "START_WORKOUT":
      return startWorkoutState(state, action.patch);

    case "RESUME_WORKOUT":
      return {
        ...state,
        tab: "today",
        mobileView: state.mobileExerciseId ? "exercise" : "exercise-list",
        workoutHistory: state.workoutHistory?.length
          ? state.workoutHistory
          : [{ mobileView: "home", mobileExerciseId: null }],
      };

    case "OPEN_EXERCISE": {
      const history: WorkoutHistoryStep[] =
        Array.isArray(state.workoutHistory) && state.workoutHistory.length
          ? [...state.workoutHistory]
          : [{ mobileView: "home", mobileExerciseId: null }];
      if (
        state.mobileView === "exercise" &&
        state.mobileExerciseId &&
        state.mobileExerciseId !== action.exerciseId
      ) {
        history.push({ mobileView: "exercise", mobileExerciseId: state.mobileExerciseId });
      } else if (state.mobileView !== "exercise") {
        history.push({ mobileView: "exercise-list", mobileExerciseId: null });
      }
      return {
        ...state,
        mobileExerciseId: action.exerciseId,
        mobileView: "exercise",
        workoutHistory: history.slice(-24),
        ...(state.mobileExerciseId !== action.exerciseId
          ? { timerBase: 0, timerStartedAt: null, restEndsAt: null, restPendingFor: null }
          : { timerStartedAt: null }),
      };
    }

    case "NAVIGATE_BACK": {
      const pausedElapsed =
        (state.timerBase || 0) +
        (state.timerStartedAt
          ? Math.max(0, Math.floor((action.now - state.timerStartedAt) / 1000))
          : 0);
      const history: WorkoutHistoryStep[] = Array.isArray(state.workoutHistory)
        ? [...state.workoutHistory]
        : [];
      const target: WorkoutHistoryStep = history.pop() || {
        mobileView: "exercise-list",
        mobileExerciseId: null,
      };
      const nextView = target.mobileView || "exercise-list";
      const nextExerciseId =
        nextView === "exercise" ? target.mobileExerciseId : state.mobileExerciseId;
      const changingExercise = nextView === "exercise" && nextExerciseId !== state.mobileExerciseId;
      return {
        ...state,
        mobileView: nextView,
        mobileExerciseId: nextView === "home" ? state.mobileExerciseId : nextExerciseId,
        workoutHistory: history,
        timerBase: changingExercise ? 0 : pausedElapsed,
        timerStartedAt: null,
        ...(changingExercise ? { restEndsAt: null, restPendingFor: null } : {}),
      };
    }

    case "SAVE_AND_PAUSE": {
      const pausedElapsed =
        (state.timerBase || 0) +
        (state.timerStartedAt
          ? Math.max(0, Math.floor((action.now - state.timerStartedAt) / 1000))
          : 0);
      return {
        ...state,
        mobileView: "home",
        timerBase: pausedElapsed,
        timerStartedAt: null,
      };
    }

    case "CLOSE_EXERCISE_LIST":
      return { ...state, mobileView: "home", timerStartedAt: null };

    case "CHANGE_EXERCISE_LEVEL": {
      const prevOverride = state.planOverrides?.[action.exerciseId];
      let nextOverrides = state.planOverrides || {};
      if (prevOverride && "reps" in prevOverride) {
        const { reps: _cleared, ...restOverride } = prevOverride;
        nextOverrides = { ...nextOverrides };
        if (Object.keys(restOverride).length) nextOverrides[action.exerciseId] = restOverride;
        else delete nextOverrides[action.exerciseId];
      }
      return {
        ...state,
        exerciseLevels: { ...(state.exerciseLevels || {}), [action.exerciseId]: action.nextLevel },
        planOverrides: nextOverrides,
      };
    }

    case "COMPLETE_SET":
      return completeMobileSet(state, action).state;

    case "UNDO_SET":
      return undoLoggedSet(state, action.snapshot);

    case "DISCARD_SESSION":
      return discardWorkoutState(state);

    case "FINISH_SESSION":
      return finishSession(state, { completedAt: action.completedAt, id: action.id }).state;

    case "TOGGLE_HOLD_TIMER": {
      if (state.timerStartedAt) {
        const elapsedNow =
          (state.timerBase || 0) +
          Math.max(0, Math.floor((action.now - state.timerStartedAt) / 1000));
        return { ...state, timerBase: elapsedNow, timerStartedAt: null };
      }
      return { ...state, timerStartedAt: action.now, restEndsAt: null, restPendingFor: null };
    }

    case "RESET_HOLD_TIMER":
      return { ...state, timerBase: 0, timerStartedAt: null };

    case "ADJUST_REST": {
      const base =
        state.restEndsAt && state.restEndsAt > action.now ? state.restEndsAt : action.now;
      const nextEnd = base + action.delta * 1000;
      const prevTotal = state.restTotalSeconds || action.fallbackRestSeconds || 90;
      const nextTotal = Math.max(15, prevTotal + (action.delta > 0 ? action.delta : 0));
      return {
        ...state,
        restTotalSeconds: nextTotal,
        restEndsAt: nextEnd > action.now ? nextEnd : action.now,
      };
    }

    case "SKIP_REST":
      return { ...state, restEndsAt: null, restPendingFor: null };

    case "RATE_EFFORT":
      return {
        ...state,
        effort: { ...(state.effort || {}), [action.exerciseId]: action.rating },
      };

    case "CHANGE_WARMUP": {
      const prev = state.warmupSession || defaultState.warmupSession;
      return {
        ...state,
        warmupSession: typeof action.updater === "function" ? action.updater(prev) : action.updater,
      };
    }

    case "UPDATE_PROFILE": {
      const prevEquip = [...(state.profile?.equipment || [])].sort().join(",");
      const nextEquip = [...(action.nextProfile.equipment || [])].sort().join(",");
      const equipmentChanged = prevEquip !== nextEquip;
      const generated = buildPersonalizedSessionPlans({
        frequency: action.nextProfile.frequency,
        objective: action.nextProfile.objective,
        equipment: action.nextProfile.equipment,
      });
      const mergedSessions: Record<number, string[]> = equipmentChanged
        ? { ...generated.sessionPlans }
        : { ...(state.sessionPlans || {}) };
      if (!equipmentChanged) {
        for (const [idxStr, ids] of Object.entries(generated.sessionPlans)) {
          const idx = Number(idxStr);
          if (!Array.isArray(mergedSessions[idx])) mergedSessions[idx] = ids;
        }
      }
      const existingWeightLog = state.bodyWeightLog || [];
      const weightChanged =
        state.profile && Math.abs(action.nextProfile.weight - state.profile.weight) >= 0.05;
      const nextBodyWeightLog = weightChanged
        ? [
            ...existingWeightLog,
            {
              id: `bw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              d: Date.now(),
              weight: Math.round(action.nextProfile.weight * 10) / 10,
            },
          ].sort((a, b) => a.d - b.d)
        : existingWeightLog;
      return {
        ...state,
        profile: action.nextProfile,
        ...(equipmentChanged ? { planIds: generated.planIds } : {}),
        sessionPlans: mergedSessions,
        bodyWeightLog: nextBodyWeightLog,
      };
    }

    case "UPDATE_SCHEDULE": {
      if (!state.profile) return state;
      const cleanDays = [...new Set(action.scheduleDays)]
        .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
        .sort((a, b) => a - b);
      return {
        ...state,
        profile: {
          ...state.profile,
          scheduleDays: cleanDays,
          ...(action.reminderTime !== undefined ? { reminderTime: action.reminderTime } : {}),
        },
      };
    }

    case "CHANGE_SESSION_PLAN":
      return {
        ...state,
        ...(action.sessionIndex === 0 ? { planIds: action.nextIds } : {}),
        sessionPlans: { ...(state.sessionPlans || {}), [action.sessionIndex]: action.nextIds },
      };

    case "UPDATE_PLAN_OVERRIDE":
      return {
        ...state,
        planOverrides: { ...(state.planOverrides || {}), [action.exerciseId]: action.patch },
      };

    case "UPGRADE_TRACK":
      return {
        ...state,
        track: action.nextTrack,
        exerciseLevels: seedExerciseLevelsForTrack(action.nextTrack, state.exerciseLevels),
        progressionReady: false,
      };

    case "DELETE_LOG_ENTRY": {
      const target = action.targetEntry;
      return {
        ...state,
        log: (state.log || []).filter((item) =>
          target.id ? item.id !== target.id : item.d !== target.d,
        ),
      };
    }

    case "ADD_BODY_WEIGHT": {
      const nextLog = [
        ...(state.bodyWeightLog || []).filter((item) => item.id !== action.entry.id),
        action.entry,
      ].sort((a, b) => a.d - b.d);
      const latest = nextLog[nextLog.length - 1];
      const nextProfile =
        state.profile && latest
          ? { ...state.profile, weight: Math.round(latest.weight * 10) / 10 }
          : state.profile;
      return {
        ...state,
        bodyWeightLog: nextLog,
        profile: nextProfile,
      };
    }

    case "DELETE_BODY_WEIGHT": {
      const nextLog = (state.bodyWeightLog || []).filter((item) => item.id !== action.id);
      const latest = nextLog[nextLog.length - 1];
      const nextProfile =
        state.profile && latest
          ? { ...state.profile, weight: Math.round(latest.weight * 10) / 10 }
          : state.profile;
      return {
        ...state,
        bodyWeightLog: nextLog,
        profile: nextProfile,
      };
    }

    case "ADD_CUSTOM_EXERCISE": {
      const existing = state.customExercises || [];
      if (existing.some((item) => item.id === action.exercise.id)) return state;
      return {
        ...state,
        customExercises: [...existing, action.exercise],
      };
    }

    case "DELETE_CUSTOM_EXERCISE": {
      const nextCustom = (state.customExercises || []).filter((item) => item.id !== action.id);
      const nextPlanIds = (state.planIds || []).filter((id) => id !== action.id);
      const nextSessionPlans: Record<number, string[]> = {};
      for (const [k, ids] of Object.entries(state.sessionPlans || {})) {
        nextSessionPlans[Number(k)] = ids.filter((id) => id !== action.id);
      }
      return {
        ...state,
        customExercises: nextCustom,
        planIds: nextPlanIds,
        sessionPlans: nextSessionPlans,
      };
    }

    case "ADD_MEASUREMENT": {
      const nextMeasurements = [
        ...(state.measurementsLog || []).filter((item) => item.id !== action.entry.id),
        action.entry,
      ].sort((a, b) => a.d - b.d);
      return {
        ...state,
        measurementsLog: nextMeasurements,
      };
    }

    case "DELETE_MEASUREMENT":
      return {
        ...state,
        measurementsLog: (state.measurementsLog || []).filter((item) => item.id !== action.id),
      };

    case "SET_READINESS":
      return {
        ...state,
        readiness: { date: action.date, status: action.status },
      };

    case "TOGGLE_DELOAD_MODE":
      return {
        ...state,
        deloadMode: action.enabled,
      };

    case "IMPORT_STATE":
      return action.nextState;

    case "RESET_ALL":
      return defaultState;

    case "APPLY_SETUP_UPDATE":
      return typeof action.updater === "function"
        ? action.updater(state)
        : { ...state, ...action.updater };

    default:
      return state;
  }
}
