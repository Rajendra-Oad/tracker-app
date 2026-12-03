import { z } from "zod";
import { EquipmentSchema } from "./exercise";

export const LevelSchema = z.enum(["A", "B", "C", "D"]);
export const GenderSchema = z.enum(["male", "female", "other"]);
export const ObjectiveSchema = z.enum(["muscle", "fat-loss", "strength", "fitness"]);
export const GoalSchema = z.enum(["lose", "gain", "maintain", "recomp"]);
export const HeightUnitSchema = z.enum(["cm", "ft / in"]);
export const WeightUnitSchema = z.enum(["kg", "lbs"]);

export const ProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Enter your name.")
    .max(40, "Name must be 40 characters or fewer."),
  age: z
    .number()
    .finite("Enter a valid age between 13 and 90.")
    .min(13, "Enter a valid age between 13 and 90.")
    .max(90, "Enter a valid age between 13 and 90."),
  height: z
    .number()
    .finite("Enter a valid height between 120 cm and 220 cm.")
    .min(120, "Enter a valid height between 120 cm and 220 cm.")
    .max(220, "Enter a valid height between 120 cm and 220 cm."),
  weight: z
    .number()
    .finite("Enter a valid weight between 25 kg and 250 kg.")
    .min(25, "Enter a valid weight between 25 kg and 250 kg.")
    .max(250, "Enter a valid weight between 25 kg and 250 kg."),
  goalW: z
    .number()
    .finite("Enter a valid goal weight between 25 kg and 250 kg.")
    .min(25, "Enter a valid goal weight between 25 kg and 250 kg.")
    .max(250, "Enter a valid goal weight between 25 kg and 250 kg."),
  goal: GoalSchema,
  gender: GenderSchema,
  frequency: z
    .number()
    .finite()
    .int()
    .min(3, "Choose between 3 and 6 sessions per week.")
    .max(6, "Choose between 3 and 6 sessions per week."),
  objective: ObjectiveSchema,
  heightUnit: HeightUnitSchema.optional(),
  weightUnit: WeightUnitSchema.optional(),
  equipment: z.array(EquipmentSchema).optional(),
  scheduleDays: z.array(z.number().int().min(0).max(6)).optional(),
  reminderTime: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .nullable()
    .optional(),
  planStartedAt: z.number().finite().optional(),
});

export const ProfileDraftSchema = z.object({
  name: z.string().optional(),
  gender: GenderSchema.optional(),
  frequency: z.string().optional(),
  objective: ObjectiveSchema.optional(),
  age: z.string().optional(),
  height: z.string().optional(),
  weight: z.string().optional(),
  goalW: z.string().optional(),
  goal: GoalSchema.optional(),
  plan: z.number().optional(),
  heightUnit: HeightUnitSchema.optional(),
  weightUnit: WeightUnitSchema.optional(),
  equipment: z.array(EquipmentSchema).optional(),
});

export type Level = z.infer<typeof LevelSchema>;
export type Gender = z.infer<typeof GenderSchema>;
export type Objective = z.infer<typeof ObjectiveSchema>;
export type Goal = z.infer<typeof GoalSchema>;
export type HeightUnit = z.infer<typeof HeightUnitSchema>;
export type WeightUnit = z.infer<typeof WeightUnitSchema>;
export type Profile = z.infer<typeof ProfileSchema>;
export type ProfileDraft = z.infer<typeof ProfileDraftSchema>;
