import { z } from "zod";

export const MuscleCategorySchema = z.enum(["primary", "secondary", "stabilizing"]);
export const EquipmentSchema = z.enum(["bodyweight", "pull-up-bar", "weights", "machine"]);

export const MuscleActivationSchema = z.object({
  name: z.string(),
  activation: z.number(),
  category: MuscleCategorySchema,
});

export const ExerciseSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: z.string(),
  equipment: EquipmentSchema.optional(),
  variation: z.string(),
  target: z.string(),
  description: z.string(),
  technique: z.array(z.string()),
  muscles: z.array(z.string()),
  muscleWeights: z.record(z.string(), z.number()).optional(),
  primary: z.array(MuscleActivationSchema),
  secondary: z.array(MuscleActivationSchema),
  stabilizers: z.array(MuscleActivationSchema),
});

export const ExerciseProgressionStepSchema = z.object({
  variation: z.string(),
  target: z.string(),
});

export const ExerciseVariantInfoSchema = z.object({
  variation: z.string(),
  target: z.string(),
  level: z.number(),
  maxLevel: z.number(),
  hasEasier: z.boolean(),
  hasHarder: z.boolean(),
  nextHarder: ExerciseProgressionStepSchema.nullable().optional(),
  nextEasier: ExerciseProgressionStepSchema.nullable().optional(),
});

export const PlanOverrideSchema = z.object({
  sets: z.number().int().min(1).max(6).optional(),
  reps: z.number().int().min(1).max(300).optional(),
  rest: z.number().int().min(30).max(300).optional(),
});

export const ResolvedExerciseSchema = ExerciseSchema.extend({
  setsCount: z.number(),
  restSeconds: z.number(),
  variant: ExerciseVariantInfoSchema,
});

export const BodyPartDefinitionSchema = z.object({
  name: z.string(),
  keywords: z.array(z.string()),
});

export type MuscleCategory = z.infer<typeof MuscleCategorySchema>;
export type Equipment = z.infer<typeof EquipmentSchema>;
export type MuscleActivation = z.infer<typeof MuscleActivationSchema>;
export type Exercise = z.infer<typeof ExerciseSchema>;
export type ExerciseProgressionStep = z.infer<typeof ExerciseProgressionStepSchema>;
export type ExerciseVariantInfo = z.infer<typeof ExerciseVariantInfoSchema>;
export type PlanOverride = z.infer<typeof PlanOverrideSchema>;
export type ResolvedExercise = z.infer<typeof ResolvedExerciseSchema>;
export type BodyPartDefinition = z.infer<typeof BodyPartDefinitionSchema>;
