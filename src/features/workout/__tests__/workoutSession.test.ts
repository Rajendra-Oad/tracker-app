import { describe, expect, it } from "vitest";
import { EXERCISES } from "../../../data/training";
import {
  applyPlanOverride,
  buildPersonalizedSessionPlans,
  computeMuscleShares,
  findSmartSwapExercise,
  getPeriodizationPhase,
  seedExerciseLevelsForTrack,
  trackToLadderIndex,
} from "../utils/workoutSession";

describe("expanded plan generator", () => {
  it("cycles through Base, Build, Peak, and Deload phases across weeks", () => {
    expect(getPeriodizationPhase(1).name).toBe("Base");
    expect(getPeriodizationPhase(2).name).toBe("Build");
    expect(getPeriodizationPhase(3).name).toBe("Peak");
    expect(getPeriodizationPhase(4).name).toBe("Deload");
    expect(getPeriodizationPhase(5).name).toBe("Base");
  });

  it("applies multi-week periodization deltas to sets, reps, and rest", () => {
    const pushups = EXERCISES.find((e) => e.id === "push-ups")!;
    const base = applyPlanOverride(pushups, { "push-ups": { sets: 3, rest: 90 } }, {}, 1)!;
    const build = applyPlanOverride(pushups, { "push-ups": { sets: 3, rest: 90 } }, {}, 2)!;
    const peak = applyPlanOverride(pushups, { "push-ups": { sets: 3, rest: 90 } }, {}, 3)!;
    const deload = applyPlanOverride(pushups, { "push-ups": { sets: 3, rest: 90 } }, {}, 4)!;

    expect(base.setsCount).toBe(3);
    expect(build.setsCount).toBe(3);
    expect(build.target).toBe("9–11");
    expect(peak.setsCount).toBe(4);
    expect(peak.restSeconds).toBe(105);
    expect(deload.setsCount).toBe(2);
    expect(deload.restSeconds).toBe(75);
  });

  it("filters and backfills exercises when restricted to bodyweight only", () => {
    const result = buildPersonalizedSessionPlans({
      frequency: 4,
      objective: "muscle",
      equipment: ["bodyweight"],
    });

    const allIds = Object.values(result.sessionPlans).flat();
    expect(allIds.length).toBeGreaterThan(0);
    for (const id of allIds) {
      const exercise = EXERCISES.find((e) => e.id === id);
      expect(exercise?.equipment).toBe("bodyweight");
    }
    // Each of the 4 sessions should still have multiple exercises
    expect(result.sessionPlans[0].length).toBeGreaterThanOrEqual(4);
    expect(result.sessionPlans[1].length).toBeGreaterThanOrEqual(4);
  });

  it("respects equipment filter during smart exercise swaps", () => {
    const bench = EXERCISES.find((e) => e.id === "bench-press")!;
    const swap = findSmartSwapExercise(bench, ["bench-press"], ["bodyweight"]);
    expect(swap).not.toBeNull();
    expect(swap?.equipment).toBe("bodyweight");
  });

  it("maps starting and upgraded tracks to exercise ladder levels", () => {
    expect(trackToLadderIndex("A")).toBe(0);
    expect(trackToLadderIndex("B")).toBe(1);
    expect(trackToLadderIndex("C")).toBe(2);
    expect(trackToLadderIndex("D")).toBe(2);

    const beginner = seedExerciseLevelsForTrack("A");
    expect(beginner["push-ups"]).toBe(0);
    expect(beginner["squats"]).toBe(0);

    const upgraded = seedExerciseLevelsForTrack("B", { ...beginner, "push-ups": 2 });
    expect(upgraded["push-ups"]).toBe(2);
    expect(upgraded["squats"]).toBe(1);
  });

  it("computes muscle shares by muscle name rather than array position for all exercises", () => {
    const pullUps = EXERCISES.find((e) => e.id === "pull-ups")!;
    const shares = computeMuscleShares(pullUps);
    const forearms = shares.find((s) => s.muscle === "Forearms")!;
    expect(forearms.raw).toBe(64);
    expect(shares.reduce((sum, s) => sum + s.pct, 0)).toBe(100);

    for (const exercise of EXERCISES) {
      expect(exercise.primary.length).toBeGreaterThan(0);
      const exShares = computeMuscleShares(exercise);
      expect(exShares).toHaveLength(exercise.muscles.length);
      expect(exShares.reduce((sum, s) => sum + s.pct, 0)).toBe(100);
      for (const share of exShares) {
        expect(share.raw).toBe(exercise.muscleWeights?.[share.muscle]);
      }
    }
  });
});
