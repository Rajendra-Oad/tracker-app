import { describe, expect, it } from "vitest";
import { ProfileSchema } from "../profile";

const baseProfile = {
  name: "Alex",
  age: 26,
  height: 175,
  weight: 72,
  goalW: 75,
  goal: "gain" as const,
  gender: "male" as const,
  frequency: 3,
  objective: "muscle" as const,
  planStartedAt: 1700000000000,
};

describe("ProfileSchema", () => {
  it("accepts valid profile data and trims name", () => {
    const parsed = ProfileSchema.safeParse({ ...baseProfile, name: "  Alex  " });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.name).toBe("Alex");
    }
  });

  it("rejects out-of-range age, height, weight, goalW, frequency, and empty/long names", () => {
    expect(ProfileSchema.safeParse({ ...baseProfile, name: "   " }).success).toBe(false);
    expect(ProfileSchema.safeParse({ ...baseProfile, name: "A".repeat(41) }).success).toBe(false);
    expect(ProfileSchema.safeParse({ ...baseProfile, age: 12 }).success).toBe(false);
    expect(ProfileSchema.safeParse({ ...baseProfile, age: 13 }).success).toBe(true);
    expect(ProfileSchema.safeParse({ ...baseProfile, age: 91 }).success).toBe(false);
    expect(ProfileSchema.safeParse({ ...baseProfile, height: 119 }).success).toBe(false);
    expect(ProfileSchema.safeParse({ ...baseProfile, height: 221 }).success).toBe(false);
    expect(ProfileSchema.safeParse({ ...baseProfile, weight: 24 }).success).toBe(false);
    expect(ProfileSchema.safeParse({ ...baseProfile, weight: 251 }).success).toBe(false);
    expect(ProfileSchema.safeParse({ ...baseProfile, goalW: 24 }).success).toBe(false);
    expect(ProfileSchema.safeParse({ ...baseProfile, goalW: 251 }).success).toBe(false);
    expect(ProfileSchema.safeParse({ ...baseProfile, frequency: 2 }).success).toBe(false);
    expect(ProfileSchema.safeParse({ ...baseProfile, frequency: 7 }).success).toBe(false);
  });

  it("rejects invalid enum values for gender, objective, and goal", () => {
    expect(ProfileSchema.safeParse({ ...baseProfile, gender: "unknown" }).success).toBe(false);
    expect(ProfileSchema.safeParse({ ...baseProfile, objective: "cardio" }).success).toBe(false);
    expect(ProfileSchema.safeParse({ ...baseProfile, goal: "bulk" }).success).toBe(false);
  });
});
