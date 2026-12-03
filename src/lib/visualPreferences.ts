export const LOW_POWER_2D_KEY = "htf-low-power-2d";
export const HAPTICS_KEY = "htf-haptics";
const MEDIA_CACHE_NAMES = ["htf-3d-models", "htf-2d-guides"];

export function getHapticsEnabled(): boolean {
  try {
    if (typeof window === "undefined" || !window.localStorage) return true;
    return window.localStorage.getItem(HAPTICS_KEY) !== "0";
  } catch {
    return true;
  }
}

export function setHapticsEnabled(enabled: boolean): void {
  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    if (enabled) {
      window.localStorage.removeItem(HAPTICS_KEY);
    } else {
      window.localStorage.setItem(HAPTICS_KEY, "0");
    }
  } catch {
    // Ignore storage errors
  }
}

export function triggerHaptic(pattern: number | number[]): void {
  if (!getHapticsEnabled()) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // Ignore unsupported vibrate errors
  }
}

export function getLowPower2DMode(): boolean {
  try {
    if (typeof window === "undefined" || !window.localStorage) return false;
    return window.localStorage.getItem(LOW_POWER_2D_KEY) === "1";
  } catch {
    return false;
  }
}

export function setLowPower2DMode(enabled: boolean): void {
  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    if (enabled) {
      window.localStorage.setItem(LOW_POWER_2D_KEY, "1");
    } else {
      window.localStorage.removeItem(LOW_POWER_2D_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export async function clearMediaCaches(): Promise<number> {
  if (typeof caches === "undefined") return 0;
  let cleared = 0;
  for (const name of MEDIA_CACHE_NAMES) {
    try {
      const deleted = await caches.delete(name);
      if (deleted) cleared += 1;
    } catch {
      // Ignore cache deletion errors
    }
  }
  return cleared;
}
