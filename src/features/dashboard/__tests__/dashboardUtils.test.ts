import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BODY_PARTS,
  exercisesForBodyPart,
  getMinimumSafeGoalWeightKg,
  getSuggestedDay,
  getWeeklyStreak,
  getWeekNumber,
  isTimedExercise,
  parseTargetReps,
  parseUpperTargetReps,
  startOfWeek,
} from "../utils/dashboardUtils";
import type { LogEntry } from "../../../types";

function makeLogEntry(d: number): LogEntry {
  return {
    d,
    w: 1,
    kind: "planned",
    bodyPart: null,
    session: 0,
    dur: 0,
    sets: 0,
    reps: 0,
    exercises: [],
    muscles: [],
  };
}

describe("dashboardUtils", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // Sunday Nov 29, 2026 local noon
    vi.setSystemTime(new Date(2026, 10, 29, 12, 0, 0, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("computes Monday 00:00:00 local startOfWeek", () => {
    const sunday = new Date(2026, 10, 29, 15, 30, 0, 0);
    const monday = startOfWeek(sunday);
    expect(monday.getDay()).toBe(1);
    expect(monday.getFullYear()).toBe(2026);
    expect(monday.getMonth()).toBe(10);
    expect(monday.getDate()).toBe(23);
    expect(monday.getHours()).toBe(0);
    expect(monday.getMinutes()).toBe(0);
    expect(monday.getSeconds()).toBe(0);
  });

  it("computes weekly streak across consecutive active weeks", () => {
    expect(getWeeklyStreak([])).toBe(0);

    const thisWeek = new Date(2026, 10, 25, 10, 0, 0, 0).getTime();
    const lastWeek = new Date(2026, 10, 18, 10, 0, 0, 0).getTime();
    const twoWeeksAgo = new Date(2026, 10, 11, 10, 0, 0, 0).getTime();
    const fourWeeksAgo = new Date(2026, 9, 28, 10, 0, 0, 0).getTime();

    expect(
      getWeeklyStreak([
        makeLogEntry(thisWeek),
        makeLogEntry(lastWeek),
        makeLogEntry(twoWeeksAgo),
        makeLogEntry(fourWeeksAgo),
      ]),
    ).toBe(3);
    // Still counts prior consecutive streak if current week has no log yet
    expect(getWeeklyStreak([makeLogEntry(lastWeek), makeLogEntry(twoWeeksAgo)])).toBe(2);
    // Broken streak if neither this week nor last week has logs
    expect(getWeeklyStreak([makeLogEntry(twoWeeksAgo)])).toBe(0);
  });

  it("computes 1-based plan week numbers", () => {
    const today = new Date(2026, 10, 29, 12, 0, 0, 0).getTime();
    const twoWeeksBack = new Date(2026, 10, 10, 9, 0, 0, 0).getTime();

    expect(getWeekNumber(today)).toBe(1);
    expect(getWeekNumber(twoWeeksBack)).toBe(3);
    expect(getWeekNumber(new Date(2027, 0, 5).getTime())).toBe(1);
  });

  it("maps suggested training days cleanly for 3-6 day plans", () => {
    expect([0, 1, 2].map((i) => getSuggestedDay(i, 3))).toEqual([0, 2, 4]);
    expect([0, 1, 2, 3].map((i) => getSuggestedDay(i, 4))).toEqual([0, 2, 4, 6]);
    expect([0, 1, 2, 3, 4].map((i) => getSuggestedDay(i, 5))).toEqual([0, 1, 3, 5, 6]);
    expect([0, 1, 2, 3, 4, 5].map((i) => getSuggestedDay(i, 6))).toEqual([0, 1, 2, 4, 5, 6]);
  });

  it("parses target reps and timed exercises accurately", () => {
    expect(parseTargetReps("8–10")).toBe(8);
    expect(parseTargetReps("20 sec")).toBe(20);
    expect(parseTargetReps("")).toBe(8);

    expect(parseUpperTargetReps("8–10")).toBe(10);
    expect(parseUpperTargetReps("12 each")).toBe(12);
    expect(parseUpperTargetReps("")).toBe(8);

    expect(isTimedExercise({ target: "20 sec" })).toBe(true);
    expect(isTimedExercise({ target: "8–10" })).toBe(false);
    expect(isTimedExercise(null)).toBe(false);
  });

  it("matches exercises for every body part and includes Calf Raises under Legs", () => {
    BODY_PARTS.forEach((part) => {
      const matched = exercisesForBodyPart(part);
      expect(matched.length).toBeGreaterThan(0);
    });

    const legsPart = BODY_PARTS.find((part) => part.name === "Legs");
    expect(legsPart).toBeDefined();
    const legsExercises = exercisesForBodyPart(legsPart!);
    expect(legsExercises.some((exercise) => exercise.id === "calf-raises")).toBe(true);
  });

  it("computes height-relative minimum safe goal weights cleanly", () => {
    expect(getMinimumSafeGoalWeightKg(175)).toBe(50.5);
    expect(getMinimumSafeGoalWeightKg(130)).toBe(30);
    expect(getMinimumSafeGoalWeightKg(NaN)).toBe(30);
  });
});
