export type CookieConsentChoice = "accepted" | "essential";

const CONSENT_COOKIE_NAME = "htf_consent";
const CONSENT_STORAGE_KEY = "htf-cookie-consent";
const WARM_BOOT_KEY = "htf-assets-warm";
const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

export function hasWarmBootCache(): boolean {
  try {
    if (typeof window === "undefined") return false;
    return (
      window.localStorage.getItem(WARM_BOOT_KEY) === "1" ||
      window.sessionStorage.getItem(WARM_BOOT_KEY) === "1"
    );
  } catch {
    return false;
  }
}

export function markWarmBootCache(): void {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(WARM_BOOT_KEY, "1");
    window.sessionStorage.setItem(WARM_BOOT_KEY, "1");
  } catch {
    // Ignore storage quota/privacy mode errors
  }
}

export function clearWarmBootCache(): void {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.removeItem(WARM_BOOT_KEY);
    window.sessionStorage.removeItem(WARM_BOOT_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function clearCookieConsent(): void {
  clearWarmBootCache();
  try {
    if (typeof document !== "undefined") {
      document.cookie = `${CONSENT_COOKIE_NAME}=; Max-Age=0; Path=/; SameSite=Lax`;
    }
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(CONSENT_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getCookieConsent(): CookieConsentChoice | null {
  try {
    if (typeof document !== "undefined" && document.cookie) {
      const pairs = document.cookie.split(";");
      for (const raw of pairs) {
        const [k, v] = raw.trim().split("=");
        if (k === CONSENT_COOKIE_NAME && (v === "accepted" || v === "essential")) {
          return v;
        }
      }
    }
    if (typeof window !== "undefined") {
      const stored = window.localStorage.getItem(CONSENT_STORAGE_KEY);
      if (stored === "accepted" || stored === "essential") {
        return stored;
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function setCookieConsent(choice: CookieConsentChoice): void {
  try {
    if (typeof document !== "undefined") {
      const secure =
        typeof window !== "undefined" && window.location?.protocol === "https:" ? "; Secure" : "";
      document.cookie = `${CONSENT_COOKIE_NAME}=${choice}; Max-Age=${ONE_YEAR_SECONDS}; Path=/; SameSite=Lax${secure}`;
    }
    if (typeof window !== "undefined") {
      window.localStorage.setItem(CONSENT_STORAGE_KEY, choice);
    }
    if (choice === "essential") {
      clearWarmBootCache();
    }
  } catch {
    // Ignore storage errors
  }
}
