import { describe, expect, it } from "vitest";
import { defaultState } from "../../app/appState";
import { appReducer, completeMobileSet, finishSession, undoLoggedSet } from "../sessionEngine";
import type { AppState } from "../../types";

function createTestState(overrides: Partial<AppState> = {}): AppState {
  return {
    ...defaultState,
    profile: {
      name: "Alex",
      age: 25,
      height: 175,
      weight: 70,
      goalW: 75,
      goal: "gain",
      gender: "male",
      frequency: 3,
      objective: "muscle",
      planStartedAt: new Date(2026, 10, 23).getTime(),
    },
    track: "A",
    activeSession: 0,
    mobileSessionIndex: 0,
    planIds: ["push-ups", "squats"],
    sessionPlans: { 0: ["push-ups", "squats"] },
    ...overrides,
  };
}

describe("sessionEngine", () => {
  it("keeps a logged Chest set with Chest when Back restores an older Train page", () => {
    const active = createTestState({
      mobileView: "exercise-list",
      mobileBodyPartName: "Chest",
      sets: { "chair-dips-0": 6 },
      start: 1700000000000,
    });
    const home = appReducer(active, {
      type: "HISTORY_NAVIGATE",
      tab: "today",
      mobileView: "home",
      screenState: { mobileBodyPartName: null, mobileSessionIndex: 1, activeSession: 1 },
    });
    const resumed = appReducer(home, { type: "RESUME_WORKOUT" });
    expect(resumed).toMatchObject({
      mobileBodyPartName: "Chest",
      mobileView: "exercise-list",
      sets: active.sets,
    });
    const finished = finishSession(resumed, { completedAt: 1700000010000, id: "chest" });
    expect(finished.state.log.at(-1)).toMatchObject({
      kind: "body-part",
      bodyPart: "Chest",
      session: null,
      exerciseSets: { "chair-dips": [6] },
    });
    expect(finished.state.done).toBe(active.done);
  });

  it("preserves the active planned session but lets Back leave an unstarted card", () => {
    const back = {
      type: "HISTORY_NAVIGATE",
      tab: "today",
      mobileView: "home",
      screenState: { mobileBodyPartName: null, activeSession: 0, mobileSessionIndex: 0 },
    } as const;
    const planned = createTestState({
      activeSession: 2,
      mobileSessionIndex: 2,
      sets: { "push-ups-0": 10 },
    });
    expect(appReducer(planned, back)).toMatchObject({ activeSession: 2, mobileSessionIndex: 2 });
    const draft = createTestState({ mobileBodyPartName: "Chest", mobileView: "exercise-list" });
    expect(appReducer(draft, back).mobileBodyPartName).toBeNull();
  });

  it("logs sets, starts timer on first set, and caps inter-set gaps at 10 minutes", () => {
    const t0 = 1_700_000_000_000;
    const state = createTestState();

    const first = completeMobileSet(state, {
      exerciseId: "push-ups",
      setIndex: 0,
      repsValue: 10,
      now: t0,
    });

    expect(first.loggedSet?.key).toBe("push-ups-0");
    expect(first.loggedSet?.label).toBe("Logged Set 1 (10)");
    expect(first.state.start).toBe(t0);
    expect(first.state.lastSetAt).toBe(t0);
    expect(first.state.activeDurationMs).toBe(0);
    expect(first.state.sets).toEqual({ "push-ups-0": 10 });
    expect(first.state.restEndsAt).toBe(t0 + 90_000);
    expect(first.state.restPendingFor).toEqual({ exerciseId: "push-ups", setIndex: 1 });

    // Simulate leaving paused for 3 hours before logging set 2 -> gap capped at 10m
    const t1 = t0 + 3 * 60 * 60 * 1000;
    const second = completeMobileSet(first.state, {
      exerciseId: "push-ups",
      setIndex: 1,
      repsValue: 9,
      now: t1,
    });

    expect(second.state.start).toBe(t0);
    expect(second.state.lastSetAt).toBe(t1);
    expect(second.state.activeDurationMs).toBe(10 * 60 * 1000);
    expect(second.state.sets).toEqual({ "push-ups-0": 10, "push-ups-1": 9 });

    // Undo restores exact prior timestamps and clears rest timer
    const reverted = undoLoggedSet(second.state, second.loggedSet);
    expect(reverted.sets).toEqual({ "push-ups-0": 10 });
    expect(reverted.activeDurationMs).toBe(0);
    expect(reverted.lastSetAt).toBe(t0);
    expect(reverted.restEndsAt).toBeNull();
  });

  it("skips rest timer after the final set of the final exercise", () => {
    const t0 = 1_700_000_000_000;
    const state = createTestState({
      planIds: ["push-ups"],
      sessionPlans: { 0: ["push-ups"] },
      sets: { "push-ups-0": 10, "push-ups-1": 10 },
      start: t0,
      lastSetAt: t0 + 60_000,
    });

    const third = completeMobileSet(state, {
      exerciseId: "push-ups",
      setIndex: 2,
      repsValue: 10,
      now: t0 + 120_000,
    });

    expect(third.state.restEndsAt).toBeNull();
    expect(third.state.restPendingFor).toBeNull();
  });

  it("finishes a session, computes summary, PRs, progression, and resets active workout state", () => {
    const t0 = new Date(2026, 10, 29, 10, 0, 0, 0).getTime();
    const state = createTestState({
      log: [
        {
          id: "prev-1",
          d: t0 - 3 * 24 * 60 * 60 * 1000,
          w: 1,
          kind: "planned",
          bodyPart: null,
          session: 0,
          dur: 600_000,
          sets: 3,
          reps: 24,
          exercises: ["push-ups"],
          exerciseSets: { "push-ups": [8, 8, 8] },
          muscles: ["Chest"],
        },
      ],
      start: t0,
      activeDurationMs: 120_000,
      lastSetAt: t0 + 120_000,
      sets: {
        "push-ups-0": 10,
        "push-ups-1": 10,
        "push-ups-2": 10,
      },
      effort: { "push-ups": "Good" },
    });

    const completedAt = t0 + 150_000;
    const { state: nextState, summary } = finishSession(state, {
      completedAt,
      id: "workout-1",
    });

    expect(nextState.log).toHaveLength(2);
    expect(nextState.log[1]).toMatchObject({
      id: "workout-1",
      d: completedAt,
      kind: "planned",
      session: 0,
      dur: 150_000,
      sets: 3,
      reps: 30,
      exercises: ["push-ups"],
      exerciseSets: { "push-ups": [10, 10, 10] },
      effort: { "push-ups": "Good" },
    });
    expect(nextState.sets).toEqual({});
    expect(nextState.start).toBeNull();
    expect(nextState.activeDurationMs).toBe(0);
    expect(nextState.lastSetAt).toBeNull();
    expect(nextState.done).toBe(1);
    expect(nextState.progressionReady).toBe(true);

    expect(summary).toMatchObject({
      sessionNumber: 1,
      workoutLabel: "Session 1",
      sets: 3,
      reps: 30,
      durationSeconds: 150,
      prs: ["Push-ups: 10 reps"],
      canAdvance: true,
    });
    expect(summary?.progressionSuggestions).toHaveLength(1);
    expect(summary?.progressionSuggestions[0].exerciseId).toBe("push-ups");
  });

  it("discards workout and returns null summary when finishing with no logged sets", () => {
    const state = createTestState({ mobileView: "exercise-list", mobileExerciseId: "push-ups" });
    const { state: nextState, summary } = finishSession(state);

    expect(summary).toBeNull();
    expect(nextState.mobileView).toBe("home");
    expect(nextState.mobileExerciseId).toBeNull();
    expect(nextState.log).toEqual([]);
  });

  it("handles named reducer actions purely without mutating inputs", () => {
    const t0 = 1_700_000_000_000;
    const initial = createTestState({
      planOverrides: { "push-ups": { sets: 4, reps: 10, rest: 60 } },
    });

    const tabbed = appReducer(initial, { type: "SET_TAB", tab: "plan" });
    expect(tabbed.tab).toBe("plan");
    expect(initial.tab).toBe("today");

    const leveled = appReducer(tabbed, {
      type: "CHANGE_EXERCISE_LEVEL",
      exerciseId: "push-ups",
      nextLevel: 2,
    });
    expect(leveled.exerciseLevels["push-ups"]).toBe(2);
    expect(leveled.planOverrides["push-ups"]).toEqual({ sets: 4, rest: 60 });

    const logged = appReducer(leveled, {
      type: "COMPLETE_SET",
      exerciseId: "push-ups",
      setIndex: 0,
      repsValue: 8,
      now: t0,
    });
    expect(logged.sets["push-ups-0"]).toBe(8);
    expect(logged.start).toBe(t0);

    const finished = appReducer(logged, {
      type: "FINISH_SESSION",
      completedAt: t0 + 90_000,
      id: "entry-1",
    });
    expect(finished.log).toHaveLength(1);
    expect(finished.sets).toEqual({});
    expect(finished.start).toBeNull();

    const accepted = appReducer(initial, { type: "ACCEPT_DISCLAIMER" });
    expect(accepted.disclaimerAccepted).toBe(true);
  });

  it("adds, deletes, and syncs bodyWeightLog entries with profile weight", () => {
    const initial = createTestState({
      profile: {
        name: "Alex",
        age: 26,
        height: 175,
        weight: 70,
        goalW: 74,
        goal: "gain",
        gender: "male",
        frequency: 3,
        objective: "muscle",
      },
    });

    const addedFirst = appReducer(initial, {
      type: "ADD_BODY_WEIGHT",
      entry: { id: "bw-1", d: 1700000000000, weight: 70.5 },
    });
    expect(addedFirst.bodyWeightLog).toHaveLength(1);
    expect(addedFirst.profile?.weight).toBe(70.5);

    const addedOlder = appReducer(addedFirst, {
      type: "ADD_BODY_WEIGHT",
      entry: { id: "bw-0", d: 1699900000000, weight: 69.8 },
    });
    expect(addedOlder.bodyWeightLog.map((e) => e.id)).toEqual(["bw-0", "bw-1"]);
    expect(addedOlder.profile?.weight).toBe(70.5);

    const deletedLatest = appReducer(addedOlder, { type: "DELETE_BODY_WEIGHT", id: "bw-1" });
    expect(deletedLatest.bodyWeightLog).toHaveLength(1);
    expect(deletedLatest.profile?.weight).toBe(69.8);

    const updatedProfile = appReducer(deletedLatest, {
      type: "UPDATE_PROFILE",
      nextProfile: { ...deletedLatest.profile!, weight: 71.2 },
    });
    expect(updatedProfile.bodyWeightLog).toHaveLength(2);
    expect(updatedProfile.bodyWeightLog[1].weight).toBe(71.2);
  });

  it("applies week > 1 periodization consistently across completeMobileSet, finishSession, and UPGRADE_TRACK", () => {
    const now = new Date(2026, 2, 15, 10, 0, 0).getTime();
    const twoWeeksAgo = now - 14 * 24 * 60 * 60 * 1000; // Peak week (week 3: +1 set, +2 reps)
    let state = createTestState({
      track: "A",
      exerciseLevels: { "push-ups": 0 },
      profile: {
        name: "Alex",
        age: 26,
        height: 175,
        weight: 70,
        goalW: 74,
        goal: "gain",
        gender: "male",
        frequency: 3,
        objective: "muscle",
        planStartedAt: twoWeeksAgo,
      },
    });

    // Peak week has 4 sets for push-ups; setIndex 3 (4th set) must be accepted
    for (let idx = 0; idx < 4; idx += 1) {
      const res = completeMobileSet(state, {
        exerciseId: "push-ups",
        setIndex: idx,
        repsValue: 14, // level 0 target is 10-12 -> Peak week is 12-14
        now: now + idx * 1000,
      });
      expect(res.loggedSet).not.toBeNull();
      state = res.state;
    }

    // 5th set should be rejected
    const fifth = completeMobileSet(state, {
      exerciseId: "push-ups",
      setIndex: 4,
      repsValue: 14,
      now: now + 5000,
    });
    expect(fifth.loggedSet).toBeNull();

    const finished = finishSession(state, { completedAt: now + 6000 });
    expect(finished.summary?.sets).toBe(4);
    expect(finished.state.progressionReady).toBe(true);
    expect(finished.summary?.progressionSuggestions).toHaveLength(1);

    const upgraded = appReducer(finished.state, { type: "UPGRADE_TRACK", nextTrack: "B" });
    expect(upgraded.track).toBe("B");
    expect(upgraded.exerciseLevels["push-ups"]).toBe(1);
    expect(upgraded.progressionReady).toBe(false);
  });
});
