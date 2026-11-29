import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  defaultState,
  LEGACY_STORAGE_KEY,
  loadState,
  normalizeLoadedState,
  STORAGE_KEY,
  STORAGE_VERSION,
} from "../appState";
import { EXERCISES } from "../../data/training";

function createMemoryStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => {
      store.set(key, String(value));
    },
    removeItem: (key) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
    keys: () => [...store.keys()],
  };
}

describe("appState loadState & normalizeLoadedState", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-29T12:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("migrates legacy v1 index-based planIds, sets, and hist ids", () => {
    const storage = createMemoryStorage({
      [LEGACY_STORAGE_KEY]: JSON.stringify({
        planIds: [0, 3, 14, 999],
        sets: { "0-0": 10, "3-1": 8, "999-0": 5 },
        log: [{ d: 1700000000000, exercises: [0, "push-ups"] }],
        hist: [{ d: 1700000000000, n: 2, ex: [0] }],
        bw: [{ d: 1700000000000, w: 70 }],
        warm: [true],
        sd: { "0-0": 1 },
        week: 2,
      }),
    });
    vi.stubGlobal("localStorage", storage);

    const loaded = loadState();

    expect(loaded.planIds).toEqual([EXERCISES[0].id, EXERCISES[3].id, EXERCISES[14].id]);
    expect(loaded.sets).toEqual({
      [`${EXERCISES[0].id}-0`]: 10,
      [`${EXERCISES[3].id}-1`]: 8,
    });
    expect(loaded.log[0].exercises).toEqual(["push-ups"]);
    expect(loaded.hist).toBeUndefined();
    expect(loaded.bw).toBeUndefined();
    expect(loaded.warm).toBeUndefined();
    expect(loaded.sd).toBeUndefined();
    expect(loaded.week).toBeUndefined();
  });

  it("backs up corrupt JSON before returning defaultState", () => {
    const rawCorrupt = "{not-valid-json";
    const storage = createMemoryStorage({
      [STORAGE_KEY]: rawCorrupt,
    });
    vi.stubGlobal("localStorage", storage);

    const loaded = loadState();

    expect(loaded).toEqual(defaultState);
    const backupKey = storage.keys().find((key) => key.startsWith("bw-tracker-backup-"));
    expect(backupKey).toBe(`bw-tracker-backup-${Date.now()}`);
    expect(storage.getItem(backupKey)).toBe(rawCorrupt);
  });

  it("fills defaults for missing or malformed fields without crashing", () => {
    const normalized = normalizeLoadedState({
      tab: "invalid-tab",
      mobileView: "exercise",
      mobileExerciseId: "non-existent",
      planOverrides: {
        "push-ups": { sets: 99, reps: 0, rest: 999 },
        unknown: { sets: 3 },
      },
      start: 1700000000000,
      sets: { "push-ups-0": 8 },
    });

    expect(normalized.tab).toBe("today");
    expect(normalized.mobileExerciseId).toBeNull();
    expect(normalized.mobileView).toBe("exercise-list");
    expect(normalized.planIds).toEqual(defaultState.planIds);
    expect(normalized.planOverrides).toEqual({
      "push-ups": { sets: 6, reps: 1, rest: 300 },
    });
    expect(normalized.lastSetAt).toBe(1700000000000);
    expect(normalized.activeDurationMs).toBe(0);
    expect(normalized.log).toEqual([]);
  });

  it("flags newer storage versions without resetting data", () => {
    const normalized = normalizeLoadedState({
      _version: STORAGE_VERSION + 1,
      profile: { name: "Alex" },
    });

    expect(normalized._newerVersion).toBe(STORAGE_VERSION + 1);
  });

  it("migrates legacy profiles to disclaimerAccepted: true and defaults new state to false", () => {
    expect(defaultState.disclaimerAccepted).toBe(false);
    expect(normalizeLoadedState({ profile: { name: "Alex" } }).disclaimerAccepted).toBe(true);
    expect(normalizeLoadedState({}).disclaimerAccepted).toBe(false);
    expect(
      normalizeLoadedState({ profile: { name: "Alex" }, disclaimerAccepted: false }).disclaimerAccepted
    ).toBe(false);
  });
});
