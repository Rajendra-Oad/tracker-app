import { describe, expect, it } from "vitest";
import { EXERCISES } from "../../../data/training";
import {
  applyPlanOverride,
  buildPersonalizedSessionPlans,
  findSmartSwapExercise,
  getPeriodizationPhase,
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
});
