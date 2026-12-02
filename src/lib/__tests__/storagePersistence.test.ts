import { afterEach, describe, expect, it, vi } from "vitest";
import {
  BACKUP_REMINDER_INTERVAL,
  dismissBackupReminder,
  dismissIosInstallPrompt,
  isIosSafari,
  markBackupCompleted,
  requestPersistentStorage,
  shouldShowBackupReminder,
  shouldShowIosInstallPrompt,
} from "../storagePersistence";

function createMemoryStorage() {
  const store = new Map<string, string>();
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
  };
}

describe("storagePersistence", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("calls navigator.storage.persist when not already persisted", async () => {
    const persisted = vi.fn().mockResolvedValue(false);
    const persist = vi.fn().mockResolvedValue(true);
    vi.stubGlobal("navigator", { storage: { persisted, persist } });

    await expect(requestPersistentStorage()).resolves.toBe(true);
    expect(persisted).toHaveBeenCalledTimes(1);
    expect(persist).toHaveBeenCalledTimes(1);
  });

  it("returns true without calling persist when already persisted", async () => {
    const persisted = vi.fn().mockResolvedValue(true);
    const persist = vi.fn().mockResolvedValue(false);
    vi.stubGlobal("navigator", { storage: { persisted, persist } });

    await expect(requestPersistentStorage()).resolves.toBe(true);
    expect(persist).not.toHaveBeenCalled();
  });

  it("detects iOS Safari only when not standalone", () => {
    const iosSafariNav = {
      userAgent:
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
      platform: "iPhone",
      maxTouchPoints: 5,
    };
    vi.stubGlobal("window", {
      navigator: iosSafariNav,
      matchMedia: () => ({ matches: false }),
    });
    expect(isIosSafari()).toBe(true);

    vi.stubGlobal("window", {
      navigator: { ...iosSafariNav, standalone: true },
      matchMedia: () => ({ matches: true }),
    });
    expect(isIosSafari()).toBe(false);

    vi.stubGlobal("window", {
      navigator: {
        userAgent:
          "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/123.0.0.0 Mobile/15E148 Safari/604.1",
        platform: "iPhone",
        maxTouchPoints: 5,
      },
      matchMedia: () => ({ matches: false }),
    });
    expect(isIosSafari()).toBe(false);
  });

  it("respects iOS install prompt dismissal cooldown", () => {
    const localStorage = createMemoryStorage();
    vi.stubGlobal("window", {
      localStorage,
      navigator: {
        userAgent:
          "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
        platform: "iPhone",
        maxTouchPoints: 5,
      },
      matchMedia: () => ({ matches: false }),
    });

    const t0 = 1_700_000_000_000;
    expect(shouldShowIosInstallPrompt(t0)).toBe(true);
    dismissIosInstallPrompt(t0);
    expect(shouldShowIosInstallPrompt(t0 + 1000)).toBe(false);
    expect(shouldShowIosInstallPrompt(t0 + 14 * 24 * 60 * 60 * 1000)).toBe(true);
  });

  it("triggers backup reminder every N workouts and resets after export or dismiss", () => {
    const localStorage = createMemoryStorage();
    vi.stubGlobal("window", { localStorage });

    expect(shouldShowBackupReminder(BACKUP_REMINDER_INTERVAL - 1)).toBe(false);
    expect(shouldShowBackupReminder(BACKUP_REMINDER_INTERVAL)).toBe(true);

    dismissBackupReminder(BACKUP_REMINDER_INTERVAL);
    expect(shouldShowBackupReminder(BACKUP_REMINDER_INTERVAL)).toBe(false);
    expect(shouldShowBackupReminder(BACKUP_REMINDER_INTERVAL * 2 - 1)).toBe(false);
    expect(shouldShowBackupReminder(BACKUP_REMINDER_INTERVAL * 2)).toBe(true);

    markBackupCompleted(BACKUP_REMINDER_INTERVAL * 2);
    expect(shouldShowBackupReminder(BACKUP_REMINDER_INTERVAL * 2)).toBe(false);
    expect(shouldShowBackupReminder(BACKUP_REMINDER_INTERVAL * 3)).toBe(true);
  });
});
