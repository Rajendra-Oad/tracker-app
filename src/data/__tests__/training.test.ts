import { describe, expect, it } from "vitest";
import { EXERCISE_MEDIA, EXERCISE_MEDIA_V1_FALLBACK, getExerciseMedia } from "../exerciseMedia";
import { EXERCISES, getExerciseVariant } from "../training";

describe("getExerciseVariant", () => {
  const pushUps = EXERCISES.find((exercise) => exercise.id === "push-ups");

  it("returns safe fallback when exercise is missing", () => {
    expect(getExerciseVariant(null, 0)).toEqual({
      variation: "",
      target: "",
      level: 1,
      maxLevel: 2,
      hasEasier: false,
      hasHarder: false,
    });
  });

  it("defaults to level 1 when levelIndex is omitted or invalid", () => {
    const variant = getExerciseVariant(pushUps, undefined);
    expect(variant.level).toBe(1);
    expect(variant.variation).toBe("Hands on table edge");
    expect(variant.target).toBe("8–10");
    expect(variant.hasEasier).toBe(true);
    expect(variant.hasHarder).toBe(true);
    expect(variant.nextEasier?.variation).toBe("Wall push-ups");
    expect(variant.nextHarder?.variation).toBe("Floor push-ups");
  });

  it("clamps levelIndex within progression bounds", () => {
    const easiest = getExerciseVariant(pushUps, -3);
    expect(easiest.level).toBe(0);
    expect(easiest.variation).toBe("Wall push-ups");
    expect(easiest.hasEasier).toBe(false);
    expect(easiest.hasHarder).toBe(true);

    const hardest = getExerciseVariant(pushUps, 99);
    expect(hardest.level).toBe(hardest.maxLevel);
    expect(hardest.variation).toBe("Diamond push-ups");
    expect(hardest.hasEasier).toBe(true);
    expect(hardest.hasHarder).toBe(false);
    expect(hardest.nextHarder).toBeNull();
  });
});

describe("EXERCISE_MEDIA", () => {
  it("provides a registry entry and cue summary for every exercise", () => {
    EXERCISES.forEach((exercise) => {
      const entry = EXERCISE_MEDIA[exercise.id];
      expect(entry).toBeDefined();
      expect(typeof entry.cueSummary).toBe("string");
      expect(entry.cueSummary.trim().length).toBeGreaterThan(0);
    });

    for (const { id } of EXERCISES) {
      expect(getExerciseMedia(id).modelUrl).toBe(`/models/motions/v2/${id}.glb`);
      expect(EXERCISE_MEDIA_V1_FALLBACK[id]).toBe(`/models/motions/${id}.glb`);
    }
    expect(getExerciseMedia("unknown-id")).toEqual({
      modelUrl: null,
      imageUrl: null,
      groundContact: false,
      cueSummary: "",
    });
  });
});
