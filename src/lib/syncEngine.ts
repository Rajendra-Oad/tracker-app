import { parseImportedState, STORAGE_VERSION } from "../app/appState";
import { mergeImportedState } from "../app/backupMerge";
import { decryptBackupPayload, encryptBackupPayload } from "./backupCrypto";
import type { AppState } from "../types";

export const SYNC_CONFIG_KEY = "htf-sync-config";
export const SYNC_DEVICE_ID_KEY = "htf-device-id";
export const SYNC_PENDING_KEY = "htf-sync-pending";
export const SYNC_PASSPHRASE_SESSION_KEY = "htf-sync-passphrase";
export const SYNC_BG_TAG = "htf-e2ee-sync";

export interface SyncConfig {
  enabled: boolean;
  endpointUrl: string;
  authToken?: string;
  lastSyncedAt?: number | null;
}

export interface SyncEnvelope {
  schemaVersion: 1;
  deviceId: string;
  updatedAt: number;
  state: AppState & { _version: number };
}

export function getOrCreateDeviceId(): string {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const existing = window.localStorage.getItem(SYNC_DEVICE_ID_KEY);
      if (existing) return existing;
      const created =
        globalThis.crypto?.randomUUID?.() ||
        `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      window.localStorage.setItem(SYNC_DEVICE_ID_KEY, created);
      return created;
    }
  } catch {
    // Ignore storage errors
  }
  return "dev-ephemeral";
}

export function getSyncConfig(): SyncConfig {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const raw = window.localStorage.getItem(SYNC_CONFIG_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SyncConfig>;
        return {
          enabled: Boolean(parsed.enabled),
          endpointUrl: typeof parsed.endpointUrl === "string" ? parsed.endpointUrl : "",
          authToken: typeof parsed.authToken === "string" ? parsed.authToken : undefined,
          lastSyncedAt: typeof parsed.lastSyncedAt === "number" ? parsed.lastSyncedAt : null,
        };
      }
    }
  } catch {
    // Ignore parse errors
  }
  return { enabled: false, endpointUrl: "", lastSyncedAt: null };
}

export function saveSyncConfig(config: SyncConfig): void {
  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    window.localStorage.setItem(SYNC_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage errors
  }
}

export function getSessionSyncPassphrase(): string {
  try {
    if (typeof window !== "undefined" && window.sessionStorage) {
      return window.sessionStorage.getItem(SYNC_PASSPHRASE_SESSION_KEY) || "";
    }
  } catch {
    // Ignore storage errors
  }
  return "";
}

export function setSessionSyncPassphrase(passphrase: string): void {
  try {
    if (typeof window === "undefined" || !window.sessionStorage) return;
    if (passphrase) {
      window.sessionStorage.setItem(SYNC_PASSPHRASE_SESSION_KEY, passphrase);
    } else {
      window.sessionStorage.removeItem(SYNC_PASSPHRASE_SESSION_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function hasPendingSync(): boolean {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage.getItem(SYNC_PENDING_KEY) === "1";
    }
  } catch {
    // Ignore storage errors
  }
  return false;
}

function setPendingSync(pending: boolean): void {
  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    if (pending) {
      window.localStorage.setItem(SYNC_PENDING_KEY, "1");
    } else {
      window.localStorage.removeItem(SYNC_PENDING_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export async function registerBackgroundSyncTag(): Promise<boolean> {
  try {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return false;
    const reg = (await navigator.serviceWorker.ready) as ServiceWorkerRegistration & {
      sync?: { register: (tag: string) => Promise<void> };
    };
    if (reg?.sync?.register) {
      await reg.sync.register(SYNC_BG_TAG);
      return true;
    }
  } catch {
    // Background Sync unsupported or denied
  }
  return false;
}

export function createSyncEnvelope(state: AppState, now: number = Date.now()): SyncEnvelope {
  return {
    schemaVersion: 1,
    deviceId: getOrCreateDeviceId(),
    updatedAt: now,
    state: { ...state, _version: STORAGE_VERSION },
  };
}

function buildAuthHeaders(config: SyncConfig): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (config.authToken?.trim()) {
    headers.Authorization = `Bearer ${config.authToken.trim()}`;
  }
  return headers;
}

export async function pushEncryptedSync(
  state: AppState,
  config: SyncConfig,
  passphrase: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: boolean; queuedOffline?: boolean; syncedAt?: number }> {
  if (!config.enabled || !config.endpointUrl.trim()) {
    throw new Error("Sync endpoint URL is required.");
  }
  const envelope = createSyncEnvelope(state);
  const ciphertext = await encryptBackupPayload(JSON.stringify(envelope), passphrase);

  try {
    const res = await fetchImpl(config.endpointUrl.trim(), {
      method: "PUT",
      headers: buildAuthHeaders(config),
      body: ciphertext,
    });
    if (!res.ok) {
      throw new Error(`Sync upload failed (${res.status}).`);
    }
    const syncedAt = Date.now();
    setPendingSync(false);
    saveSyncConfig({ ...config, lastSyncedAt: syncedAt });
    return { ok: true, syncedAt };
  } catch {
    setPendingSync(true);
    await registerBackgroundSyncTag();
    return { ok: false, queuedOffline: true };
  }
}

export async function pullAndMergeEncryptedSync(
  currentState: AppState,
  config: SyncConfig,
  passphrase: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ mergedState: AppState; remoteFound: boolean }> {
  if (!config.enabled || !config.endpointUrl.trim()) {
    throw new Error("Sync endpoint URL is required.");
  }
  const res = await fetchImpl(config.endpointUrl.trim(), {
    method: "GET",
    headers: buildAuthHeaders(config),
  });
  if (res.status === 404) {
    return { mergedState: currentState, remoteFound: false };
  }
  if (!res.ok) {
    throw new Error(`Sync download failed (${res.status}).`);
  }
  const rawCiphertext = await res.text();
  if (!rawCiphertext.trim()) {
    return { mergedState: currentState, remoteFound: false };
  }

  const plaintext = await decryptBackupPayload(rawCiphertext, passphrase);
  let parsedEnvelope: Partial<SyncEnvelope> | null = null;
  try {
    parsedEnvelope = JSON.parse(plaintext) as Partial<SyncEnvelope>;
  } catch {
    throw new Error("Decrypted sync payload is not valid JSON.");
  }

  const rawStateText = parsedEnvelope?.state ? JSON.stringify(parsedEnvelope.state) : plaintext;
  const imported = parseImportedState(rawStateText);
  if (imported.error || !imported.state) {
    throw new Error(imported.error || "Remote sync payload is invalid.");
  }

  const mergedState = mergeImportedState(currentState, imported.state);
  return { mergedState, remoteFound: true };
}
