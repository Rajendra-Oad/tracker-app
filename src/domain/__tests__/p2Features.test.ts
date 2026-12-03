import { describe, expect, it } from "vitest";
import { defaultState, normalizeLoadedState } from "../../app/appState";
import { getPlanWeek } from "../../features/workout/utils/workoutSession";
import { appReducer, finishSession } from "../sessionEngine";
import type { AppState, Exercise, LogEntry } from "../../types";

const customMove: Exercise = {
  id: "custom-bulgarian-1a2b",
  name: "Bulgarian Split Squat",
  category: "Lower body",
  equipment: "weights",
  variation: "Custom",
  target: "10",
  description: "Custom weights exercise targeting Legs.",
  technique: ["Control each rep."],
  muscles: ["Legs"],
  muscleWeights: { Legs: 90 },
  primary: [{ name: "Legs", activation: 90, category: "primary" }],
  secondary: [],
  stabilizers: [],
};

describe("P2 features: custom exercises, measurements, and weight PRs", () => {
  it("adds and deletes custom exercises and cleans up plans", () => {
    let state = appReducer(defaultState, { type: "ADD_CUSTOM_EXERCISE", exercise: customMove });
    expect(state.customExercises).toHaveLength(1);

    state = appReducer(state, {
      type: "CHANGE_SESSION_PLAN",
      sessionIndex: 0,
      nextIds: ["push-ups", customMove.id],
    });
    expect(state.sessionPlans[0]).toContain(customMove.id);

    state = appReducer(state, { type: "DELETE_CUSTOM_EXERCISE", id: customMove.id });
    expect(state.customExercises).toHaveLength(0);
    expect(state.sessionPlans[0]).not.toContain(customMove.id);
  });

  it("preserves custom exercise IDs during normalizeLoadedState", () => {
    const restored = normalizeLoadedState({
      ...defaultState,
      _version: 2,
      customExercises: [customMove],
      planIds: ["push-ups", customMove.id],
    });
    expect(restored.customExercises).toHaveLength(1);
    expect(restored.planIds).toContain(customMove.id);
  });

  it("adds and deletes body measurements sorted chronologically", () => {
    let state = appReducer(defaultState, {
      type: "ADD_MEASUREMENT",
      entry: { id: "bm-2", d: 2000, waistCm: 80 },
    });
    state = appReducer(state, {
      type: "ADD_MEASUREMENT",
      entry: { id: "bm-1", d: 1000, waistCm: 82 },
    });
    expect(state.measurementsLog.map((m) => m.id)).toEqual(["bm-1", "bm-2"]);

    state = appReducer(state, { type: "DELETE_MEASUREMENT", id: "bm-1" });
    expect(state.measurementsLog.map((m) => m.id)).toEqual(["bm-2"]);
  });

  it("detects weight PRs in finishSession", () => {
    const priorLog: LogEntry = {
      id: "log-1",
      d: 1000,
      w: 1,
      kind: "planned",
      bodyPart: null,
      session: 0,
      dur: 60000,
      sets: 1,
      reps: 10,
      exercises: ["bench-press"],
      exerciseSets: { "bench-press": [10] },
      exerciseSetWeights: { "bench-press": [40] },
      muscles: ["Chest"],
    };
    const state: AppState = {
      ...defaultState,
      log: [priorLog],
      start: 2000,
      sets: { "bench-press-0": 8 },
      setWeights: { "bench-press-0": 45 },
    };
    const { summary } = finishSession(state, { completedAt: 5000, id: "log-2" });
    expect(summary?.prs).toContain("Bench Press: 45 kg PR");
  });

  it("supports readiness check-in, deload override, and bodyFatPct measurement", () => {
    let state = appReducer(defaultState, {
      type: "SET_READINESS",
      date: "2026-12-03",
      status: "sore",
    });
    expect(state.readiness).toEqual({ date: "2026-12-03", status: "sore" });

    state = appReducer(state, { type: "TOGGLE_DELOAD_MODE", enabled: true });
    expect(state.deloadMode).toBe(true);
    expect(getPlanWeek(state)).toBe(4);

    state = appReducer(state, {
      type: "ADD_MEASUREMENT",
      entry: { id: "bm-fat", d: 3000, waistCm: 79, bodyFatPct: 15.2 },
    });
    expect(state.measurementsLog[0].bodyFatPct).toBe(15.2);
  });
});
