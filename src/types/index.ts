export type {
  BodyPartDefinition,
  Equipment,
  Exercise,
  ExerciseProgressionStep,
  ExerciseVariantInfo,
  MuscleActivation,
  MuscleCategory,
  PlanOverride,
  ResolvedExercise,
} from "../schemas/exercise";
export type {
  Gender,
  Goal,
  HeightUnit,
  Level,
  Objective,
  Profile,
  ProfileDraft,
  WeightUnit,
} from "../schemas/profile";
export type { BodyMeasurementEntry, BodyWeightEntry, EffortRating, LogEntry } from "../schemas/log";
export type {
  AppState,
  AppTab,
  MobileView,
  RestPendingTarget,
  ThemeMode,
  WarmupSession,
  WorkoutHistoryStep,
} from "../schemas/state";

import type { Exercise, PlanOverride } from "../schemas/exercise";
import type { BodyMeasurementEntry, BodyWeightEntry, EffortRating, LogEntry } from "../schemas/log";
import type { Level, Profile } from "../schemas/profile";
import type { AppState, AppTab, MobileView, ThemeMode, WarmupSession } from "../schemas/state";

export interface UndoSetSnapshot {
  key: string;
  label: string;
  prevStart: number | null;
  prevActiveDurationMs: number;
  prevLastSetAt: number | null;
}

export interface ProgressionSuggestion {
  exerciseId: string;
  name: string;
  nextLevel: number;
  nextVariation: string;
  nextTarget: string;
}

export interface WorkoutSummaryData {
  sessionNumber: number;
  workoutLabel: string;
  sets: number;
  reps: number;
  durationSeconds: number;
  muscles: string[];
  prs: string[];
  progressionSuggestions: ProgressionSuggestion[];
  streak: number;
  canAdvance: boolean;
}

export type AppAction =
  | { type: "ACCEPT_DISCLAIMER" }
  | { type: "SET_TAB"; tab: AppTab }
  | { type: "SET_THEME"; theme: ThemeMode }
  | {
      type: "HISTORY_NAVIGATE";
      tab: AppTab;
      mobileView: MobileView;
      screenState?: Record<string, string | number | boolean | null>;
    }
  | { type: "PAUSE_ACTIVE_HOLD"; now: number }
  | { type: "START_WORKOUT"; patch?: Partial<AppState> }
  | { type: "RESUME_WORKOUT" }
  | { type: "OPEN_EXERCISE"; exerciseId: string }
  | { type: "NAVIGATE_BACK"; now: number }
  | { type: "SAVE_AND_PAUSE"; now: number }
  | { type: "CLOSE_EXERCISE_LIST" }
  | { type: "CHANGE_EXERCISE_LEVEL"; exerciseId: string; nextLevel: number }
  | {
      type: "COMPLETE_SET";
      exerciseId: string;
      setIndex?: number;
      repsValue: number;
      weightValue?: number;
      sessionExercises?: Exercise[];
      now?: number;
    }
  | { type: "UNDO_SET"; snapshot: UndoSetSnapshot | null }
  | { type: "DISCARD_SESSION" }
  | { type: "FINISH_SESSION"; completedAt?: number; id?: string }
  | { type: "TOGGLE_HOLD_TIMER"; now: number }
  | { type: "RESET_HOLD_TIMER" }
  | { type: "ADJUST_REST"; delta: number; now: number; fallbackRestSeconds?: number }
  | { type: "SKIP_REST" }
  | { type: "RATE_EFFORT"; exerciseId: string; rating: EffortRating }
  | {
      type: "CHANGE_WARMUP";
      updater: WarmupSession | ((prev: WarmupSession) => WarmupSession);
    }
  | { type: "UPDATE_PROFILE"; nextProfile: Profile }
  | { type: "UPDATE_SCHEDULE"; scheduleDays: number[]; reminderTime?: string | null }
  | { type: "CHANGE_SESSION_PLAN"; sessionIndex: number; nextIds: string[] }
  | { type: "UPDATE_PLAN_OVERRIDE"; exerciseId: string; patch: PlanOverride }
  | { type: "UPGRADE_TRACK"; nextTrack: Level }
  | { type: "DELETE_LOG_ENTRY"; targetEntry: Pick<LogEntry, "id" | "d"> }
  | { type: "ADD_BODY_WEIGHT"; entry: BodyWeightEntry }
  | { type: "DELETE_BODY_WEIGHT"; id: string }
  | { type: "ADD_CUSTOM_EXERCISE"; exercise: Exercise }
  | { type: "DELETE_CUSTOM_EXERCISE"; id: string }
  | { type: "ADD_MEASUREMENT"; entry: BodyMeasurementEntry }
  | { type: "DELETE_MEASUREMENT"; id: string }
  | { type: "SET_READINESS"; date: string; status: "fresh" | "moderate" | "sore" }
  | { type: "TOGGLE_DELOAD_MODE"; enabled: boolean }
  | { type: "IMPORT_STATE"; nextState: AppState }
  | { type: "RESET_ALL" }
  | {
      type: "APPLY_SETUP_UPDATE";
      updater: Partial<AppState> | ((prev: AppState) => AppState);
    };
