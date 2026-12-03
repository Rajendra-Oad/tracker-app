import { describe, expect, it } from "vitest";
import { defaultState } from "../appState";
import { MAX_BACKUP_FILE_BYTES, mergeImportedState, summarizeBackupDiff } from "../backupMerge";
import type { AppState, LogEntry, Profile } from "../../types";

const baseProfile: Profile = {
  name: "Alex",
  age: 28,
  height: 175,
  weight: 72,
  goalW: 76,
  goal: "gain",
  gender: "male",
  frequency: 3,
  objective: "muscle",
};

function makeLog(id: string, d: number): LogEntry {
  return {
    id,
    d,
    w: 1,
    kind: "planned",
    bodyPart: null,
    session: 0,
    dur: 120000,
    sets: 3,
    reps: 24,
    exercises: ["push-ups"],
    muscles: ["Chest"],
  };
}

describe("backupMerge", () => {
  it("enforces a 10 MB backup file size limit", () => {
    expect(MAX_BACKUP_FILE_BYTES).toBe(10 * 1024 * 1024);
  });

  it("summarizes diff between current and incoming backups", () => {
    const current: AppState = {
      ...defaultState,
      profile: baseProfile,
      log: [makeLog("w1", 1000), makeLog("w2", 2000)],
      bodyWeightLog: [{ id: "bw1", d: 1000, weight: 72 }],
    };
    const incoming: AppState = {
      ...defaultState,
      profile: { ...baseProfile, name: "Alex B" },
      log: [makeLog("w2", 2000), makeLog("w3", 3000)],
      bodyWeightLog: [
        { id: "bw1", d: 1000, weight: 72 },
        { id: "bw2", d: 3000, weight: 73.5 },
      ],
    };

    const diff = summarizeBackupDiff(current, incoming);
    expect(diff.incomingName).toBe("Alex B");
    expect(diff.incomingWorkouts).toBe(2);
    expect(diff.newWorkouts).toBe(1);
    expect(diff.duplicateWorkouts).toBe(1);
    expect(diff.incomingWeights).toBe(2);
    expect(diff.newWeights).toBe(1);
    expect(diff.duplicateWeights).toBe(1);
  });

  it("merges workouts, body weights, and exercise levels without losing existing entries", () => {
    const current: AppState = {
      ...defaultState,
      disclaimerAccepted: true,
      profile: baseProfile,
      exerciseLevels: { "push-ups": 2, squats: 1 },
      log: [makeLog("w2", 2000)],
      bodyWeightLog: [{ id: "bw1", d: 1000, weight: 72 }],
    };
    const incoming: AppState = {
      ...defaultState,
      disclaimerAccepted: true,
      profile: { ...baseProfile, name: "Old Device" },
      exerciseLevels: { "push-ups": 1, squats: 3, plank: 2 },
      log: [makeLog("w1", 1000), makeLog("w2", 2000)],
      bodyWeightLog: [
        { id: "bw1", d: 1000, weight: 72 },
        { id: "bw2", d: 3000, weight: 74.2 },
      ],
    };

    const merged = mergeImportedState(current, incoming);
    expect(merged.profile?.name).toBe("Alex");
    expect(merged.profile?.weight).toBe(74.2);
    expect(merged.log.map((item) => item.id)).toEqual(["w1", "w2"]);
    expect(merged.bodyWeightLog.map((item) => item.id)).toEqual(["bw1", "bw2"]);
    expect(merged.exerciseLevels).toEqual({
      "push-ups": 2,
      squats: 3,
      plank: 2,
    });
  });
});
