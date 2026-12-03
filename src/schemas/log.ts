import { z } from "zod";

export const EffortRatingSchema = z.enum(["Easy", "Good", "Hard"]);

export const LogEntrySchema = z.object({
  id: z.string().optional(),
  d: z.number().finite(),
  w: z.number().finite().catch(1),
  kind: z.enum(["planned", "body-part"]).catch("planned"),
  bodyPart: z.string().nullable().catch(null),
  session: z.number().int().nullable().catch(null),
  dur: z.number().finite().catch(0),
  sets: z.number().finite().catch(0),
  reps: z.number().finite().catch(0),
  exercises: z.array(z.string()).catch([]),
  exerciseSets: z.record(z.string(), z.array(z.number())).optional(),
  exerciseSetWeights: z.record(z.string(), z.array(z.number().min(0))).optional(),
  effort: z.record(z.string(), EffortRatingSchema).optional(),
  muscles: z.array(z.string()).catch([]),
});

export type EffortRating = z.infer<typeof EffortRatingSchema>;
export type LogEntry = z.infer<typeof LogEntrySchema>;

export const BodyWeightEntrySchema = z.object({
  id: z.string().min(1),
  d: z.number().finite(),
  weight: z.number().finite().min(25).max(250),
  note: z.string().trim().max(120).optional(),
});

export type BodyWeightEntry = z.infer<typeof BodyWeightEntrySchema>;

export const BodyMeasurementEntrySchema = z.object({
  id: z.string().min(1),
  d: z.number().finite(),
  waistCm: z.number().finite().min(30).max(250).optional(),
  chestCm: z.number().finite().min(40).max(250).optional(),
  armsCm: z.number().finite().min(15).max(100).optional(),
  thighsCm: z.number().finite().min(25).max(150).optional(),
  hipsCm: z.number().finite().min(40).max(250).optional(),
  bodyFatPct: z.number().finite().min(3).max(65).optional(),
  note: z.string().trim().max(120).optional(),
});

export type BodyMeasurementEntry = z.infer<typeof BodyMeasurementEntrySchema>;
