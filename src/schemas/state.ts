import { z } from "zod";
import { ExerciseSchema, PlanOverrideSchema } from "./exercise";
import {
  BodyMeasurementEntrySchema,
  BodyWeightEntrySchema,
  EffortRatingSchema,
  LogEntrySchema,
} from "./log";
import { LevelSchema, ProfileDraftSchema, ProfileSchema } from "./profile";

export const ThemeModeSchema = z.enum(["system", "light", "dark"]);
export const AppTabSchema = z.enum(["today", "plan", "progress"]);
export const MobileViewSchema = z.enum(["home", "exercise-list", "exercise"]);

export const WorkoutHistoryStepSchema = z.object({
  mobileView: MobileViewSchema,
  mobileExerciseId: z.string().nullable(),
});

export const RestPendingTargetSchema = z.object({
  exerciseId: z.string().nullable(),
  setIndex: z.number().int(),
});

export const WarmupSessionSchema = z.object({
  done: z.record(z.string(), z.boolean()).catch({}),
  seconds: z.number().int().min(0).max(300).catch(150),
  skipped: z.boolean().catch(false),
});

export const AppStateSchema = z.object({
  disclaimerAccepted: z.boolean(),
  profile: ProfileSchema.nullable(),
  profileDraft: ProfileDraftSchema.nullable(),
  profileStep: z.number().int().min(1).max(6).nullable(),
  theme: ThemeModeSchema,
  tab: AppTabSchema,
  mobileView: MobileViewSchema,
  activeSession: z.number().int().min(0).max(5),
  mobileSessionIndex: z.number().int().min(0).max(5),
  mobileBodyPartName: z.string().nullable(),
  mobileExerciseId: z.string().nullable(),
  workoutHistory: z.array(WorkoutHistoryStepSchema),
  timerBase: z.number().min(0),
  timerStartedAt: z.number().positive().nullable(),
  restEndsAt: z.number().positive().nullable(),
  restTotalSeconds: z.number().int().min(15).max(600),
  restPendingFor: RestPendingTargetSchema.nullable(),
  track: LevelSchema,
  progressionReady: z.boolean(),
  planIds: z.array(z.string()),
  sessionPlans: z.record(z.coerce.number().int().min(0).max(5), z.array(z.string())),
  planOverrides: z.record(z.string(), PlanOverrideSchema),
  exerciseLevels: z.record(z.string(), z.number().int().min(0).max(5)),
  effort: z.record(z.string(), EffortRatingSchema),
  done: z.number().int().min(0),
  sets: z.record(z.string(), z.number()),
  setWeights: z.record(z.string(), z.number().min(0)).catch({}),
  log: z.array(LogEntrySchema),
  bodyWeightLog: z.array(BodyWeightEntrySchema),
  customExercises: z.array(ExerciseSchema).catch([]),
  measurementsLog: z.array(BodyMeasurementEntrySchema).catch([]),
  deloadMode: z.boolean().catch(false),
  readiness: z
    .object({
      date: z.string(),
      status: z.enum(["fresh", "moderate", "sore"]),
    })
    .nullable()
    .catch(null),
  warmupSession: WarmupSessionSchema,
  start: z.number().finite().positive().nullable(),
  activeDurationMs: z.number().finite().min(0),
  lastSetAt: z.number().finite().positive().nullable(),
  _newerVersion: z.number().optional(),
});

export type ThemeMode = z.infer<typeof ThemeModeSchema>;
export type AppTab = z.infer<typeof AppTabSchema>;
export type MobileView = z.infer<typeof MobileViewSchema>;
export type WorkoutHistoryStep = z.infer<typeof WorkoutHistoryStepSchema>;
export type RestPendingTarget = z.infer<typeof RestPendingTargetSchema>;
export type WarmupSession = z.infer<typeof WarmupSessionSchema>;
export type AppState = z.infer<typeof AppStateSchema>;
