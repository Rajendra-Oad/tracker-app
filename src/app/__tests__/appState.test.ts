import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  defaultState,
  LEGACY_STORAGE_KEY,
  loadState,
  normalizeLoadedState,
  STORAGE_KEY,
  STORAGE_VERSION,
  THEME_STORAGE_KEY,
} from "../appState";
import { EXERCISES } from "../../data/training";

function createMemoryStorage(initial: Record<string, string> = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => (store.has(key) ? (store.get(key) ?? null) : null),
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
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
    expect((loaded as Record<string, unknown>).hist).toBeUndefined();
    expect((loaded as Record<string, unknown>).bw).toBeUndefined();
    expect((loaded as Record<string, unknown>).warm).toBeUndefined();
    expect((loaded as Record<string, unknown>).sd).toBeUndefined();
    expect((loaded as Record<string, unknown>).week).toBeUndefined();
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
    expect(storage.getItem(backupKey!)).toBe(rawCorrupt);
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
      normalizeLoadedState({ profile: { name: "Alex" }, disclaimerAccepted: false })
        .disclaimerAccepted,
    ).toBe(false);
  });

  it("returns defaultState when localStorage is empty", () => {
    const storage = createMemoryStorage();
    vi.stubGlobal("localStorage", storage);

    expect(loadState()).toEqual(defaultState);
  });

  it("uses the synchronous theme preference over a stale app-state mirror", () => {
    const storage = createMemoryStorage({
      [STORAGE_KEY]: JSON.stringify({ ...defaultState, theme: "light" }),
      [THEME_STORAGE_KEY]: "dark",
    });
    vi.stubGlobal("localStorage", storage);

    expect(loadState().theme).toBe("dark");
    expect(JSON.parse(storage.getItem(STORAGE_KEY) || "{}").theme).toBe("dark");
  });

  it("uses the boot mirror for database-only startup and missing legacy theme fields", () => {
    const storage = createMemoryStorage({ [THEME_STORAGE_KEY]: "dark" });
    vi.stubGlobal("localStorage", storage);
    expect(loadState().theme).toBe("dark");

    storage.setItem(STORAGE_KEY, JSON.stringify({ ...defaultState, theme: undefined }));
    expect(loadState().theme).toBe("dark");
  });

  it("keeps System as an explicit preference and safely ignores invalid boot values", () => {
    const storage = createMemoryStorage({
      [STORAGE_KEY]: JSON.stringify({ ...defaultState, theme: "system" }),
      [THEME_STORAGE_KEY]: "not-a-theme",
    });
    vi.stubGlobal("localStorage", storage);

    expect(loadState().theme).toBe("system");

    storage.setItem(STORAGE_KEY, JSON.stringify({ ...defaultState, theme: 123 }));
    expect(loadState().theme).toBe("system");
  });

  it("loads valid v2 state cleanly via AppStateSchema", () => {
    const validState = {
      ...defaultState,
      _version: STORAGE_VERSION,
      disclaimerAccepted: true,
      profile: {
        name: "Sam",
        age: 28,
        height: 178,
        weight: 74,
        goalW: 78,
        goal: "gain",
        gender: "male",
        frequency: 4,
        objective: "muscle",
        planStartedAt: 1700000000000,
      },
      theme: "dark",
      track: "B",
      log: [
        {
          id: "log-1",
          d: 1700000000000,
          w: 1,
          kind: "planned",
          bodyPart: null,
          session: 0,
          dur: 1200000,
          sets: 6,
          reps: 48,
          exercises: ["push-ups"],
          muscles: ["Chest"],
        },
      ],
    };
    const storage = createMemoryStorage({
      [STORAGE_KEY]: JSON.stringify(validState),
    });
    vi.stubGlobal("localStorage", storage);

    const loaded = loadState();
    expect(loaded.profile?.name).toBe("Sam");
    expect(loaded.theme).toBe("dark");
    expect(loaded.track).toBe("B");
    expect(loaded.log).toHaveLength(1);
  });

  it("recovers valid fields when other fields have wrong types or partly corrupted log entries", () => {
    const storage = createMemoryStorage({
      [STORAGE_KEY]: JSON.stringify({
        _version: STORAGE_VERSION,
        disclaimerAccepted: true,
        theme: 123,
        track: "Z",
        profileDraft: { gender: "invalid-gender", age: 99 },
        log: [
          {
            id: "good-1",
            d: 1700000000000,
            w: 1,
            session: 0,
            dur: 600000,
            sets: 3,
            reps: 24,
            exercises: ["push-ups"],
            muscles: ["Chest"],
          },
          "corrupt-entry",
          { d: "not-a-timestamp", exercises: ["push-ups"] },
        ],
      }),
    });
    vi.stubGlobal("localStorage", storage);

    const loaded = loadState();
    expect(loaded.theme).toBe("system");
    expect(loaded.track).toBe("A");
    expect(loaded.profileDraft).toBeNull();
    expect(loaded.log).toHaveLength(1);
    expect(loaded.log[0].id).toBe("good-1");
  });

  it("flags future _version via loadState without wiping stored data", () => {
    const storage = createMemoryStorage({
      [STORAGE_KEY]: JSON.stringify({
        _version: STORAGE_VERSION + 5,
        profile: { name: "Future User" },
      }),
    });
    vi.stubGlobal("localStorage", storage);

    const loaded = loadState();
    expect(loaded._newerVersion).toBe(STORAGE_VERSION + 5);
    expect(loaded.profile).toBeNull();
  });

  it("normalizes and sorts bodyWeightLog entries while filtering invalid entries", () => {
    const normalized = normalizeLoadedState({
      _version: STORAGE_VERSION,
      disclaimerAccepted: true,
      bodyWeightLog: [
        { id: "bw-2", d: 1700100000000, weight: 71.5, note: "  Morning  " },
        { id: "bw-1", d: 1700000000000, weight: 72 },
        { id: "bw-bad", d: 1700200000000, weight: 10 },
        "corrupt",
      ],
    });

    expect(normalized.bodyWeightLog).toHaveLength(2);
    expect(normalized.bodyWeightLog.map((e) => e.id)).toEqual(["bw-1", "bw-2"]);
    expect(normalized.bodyWeightLog[1].note).toBe("Morning");
  });
});
