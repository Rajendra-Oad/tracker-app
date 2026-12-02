export const BACKUP_REMINDER_INTERVAL = 5;
const IOS_INSTALL_COOLDOWN_MS = 14 * 24 * 60 * 60 * 1000;

const A2HS_DISMISSED_KEY = "htf-a2hs-dismissed";
const BACKUP_REMINDER_KEY = "htf-backup-reminder";

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (typeof navigator === "undefined" || !("storage" in navigator) || !navigator.storage) {
      return false;
    }
    if (typeof navigator.storage.persisted === "function") {
      const alreadyPersisted = await navigator.storage.persisted();
      if (alreadyPersisted) return true;
    }
    if (typeof navigator.storage.persist === "function") {
      return await navigator.storage.persist();
    }
  } catch {
    // Ignore storage API errors in restricted or unsupported environments
  }
  return false;
}

export function isStandaloneApp(): boolean {
  try {
    if (typeof window === "undefined") return false;
    const nav = window.navigator as Navigator & { standalone?: boolean };
    return Boolean(
      window.matchMedia?.("(display-mode: standalone)").matches || nav.standalone === true,
    );
  } catch {
    return false;
  }
}

export function isIosSafari(
  userAgent: string = typeof window !== "undefined" ? window.navigator?.userAgent || "" : "",
  platform: string = typeof window !== "undefined" ? window.navigator?.platform || "" : "",
  maxTouchPoints: number = typeof window !== "undefined"
    ? window.navigator?.maxTouchPoints || 0
    : 0,
): boolean {
  if (!userAgent || isStandaloneApp()) return false;
  const isIosDevice =
    /iPad|iPhone|iPod/.test(userAgent) || (platform === "MacIntel" && maxTouchPoints > 1);
  if (!isIosDevice) return false;
  const isThirdPartyIosBrowser = /CriOS|FxiOS|OPiOS|EdgiOS|DuckDuckGo/i.test(userAgent);
  return /Safari/i.test(userAgent) && !isThirdPartyIosBrowser;
}

export function shouldShowIosInstallPrompt(now: number = Date.now()): boolean {
  if (!isIosSafari()) return false;
  try {
    if (typeof window === "undefined") return false;
    const raw = window.localStorage?.getItem(A2HS_DISMISSED_KEY);
    if (!raw) return true;
    const dismissedAt = Number(raw);
    if (!Number.isFinite(dismissedAt)) return false;
    return now - dismissedAt >= IOS_INSTALL_COOLDOWN_MS;
  } catch {
    return false;
  }
}

export function dismissIosInstallPrompt(now: number = Date.now()): void {
  try {
    if (typeof window === "undefined") return;
    window.localStorage?.setItem(A2HS_DISMISSED_KEY, String(now));
  } catch {
    // Ignore storage errors
  }
}

function readLastHandledBackupCount(): number {
  try {
    if (typeof window === "undefined") return 0;
    const raw = window.localStorage?.getItem(BACKUP_REMINDER_KEY);
    if (!raw) return 0;
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === "object" &&
      "lastHandledCount" in parsed &&
      typeof (parsed as { lastHandledCount: unknown }).lastHandledCount === "number"
    ) {
      return (parsed as { lastHandledCount: number }).lastHandledCount;
    }
  } catch {
    // Ignore storage/parse errors
  }
  return 0;
}

function recordBackupHandled(workoutCount: number): void {
  try {
    if (typeof window === "undefined") return;
    const nextCount = Math.max(readLastHandledBackupCount(), Math.max(0, Math.floor(workoutCount)));
    window.localStorage?.setItem(
      BACKUP_REMINDER_KEY,
      JSON.stringify({ lastHandledCount: nextCount }),
    );
  } catch {
    // Ignore storage errors
  }
}

export function shouldShowBackupReminder(workoutCount: number): boolean {
  if (!Number.isInteger(workoutCount) || workoutCount <= 0) return false;
  if (workoutCount % BACKUP_REMINDER_INTERVAL !== 0) return false;
  return readLastHandledBackupCount() < workoutCount;
}

export function dismissBackupReminder(workoutCount: number): void {
  recordBackupHandled(workoutCount);
}

export function markBackupCompleted(workoutCount: number): void {
  recordBackupHandled(workoutCount);
}
