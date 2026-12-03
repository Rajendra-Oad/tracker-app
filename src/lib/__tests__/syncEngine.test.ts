import { describe, expect, it, vi } from "vitest";
import { defaultState } from "../../app/appState";
import { isEncryptedBackupEnvelope } from "../backupCrypto";
import {
  createSyncEnvelope,
  pullAndMergeEncryptedSync,
  pushEncryptedSync,
  type SyncConfig,
} from "../syncEngine";
import type { AppState, LogEntry, Profile } from "../../types";

const profile: Profile = {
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
    dur: 90000,
    sets: 3,
    reps: 30,
    exercises: ["push-ups"],
    muscles: ["Chest"],
  };
}

describe("P4: Zero-knowledge E2EE sync engine", () => {
  const config: SyncConfig = {
    enabled: true,
    endpointUrl: "https://example.invalid/htf-sync",
    authToken: "secret-token",
  };

  it("uploads strictly AES-GCM ciphertext and never plaintext", async () => {
    const localState: AppState = {
      ...defaultState,
      disclaimerAccepted: true,
      profile,
      log: [makeLog("w1", 1000)],
    };

    let uploadedBody = "";
    const mockFetch = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      uploadedBody = String(init?.body || "");
      return new Response(null, { status: 200 });
    }) as unknown as typeof fetch;

    const result = await pushEncryptedSync(localState, config, "sync-pass-123", mockFetch);
    expect(result.ok).toBe(true);
    expect(isEncryptedBackupEnvelope(uploadedBody)).toBe(true);
    expect(uploadedBody).not.toContain("Alex");
    expect(uploadedBody).not.toContain("push-ups");
  });

  it("queues offline when network upload fails", async () => {
    const localState: AppState = { ...defaultState, profile };
    const failingFetch = vi.fn(async () => {
      throw new Error("Network offline");
    }) as unknown as typeof fetch;

    const result = await pushEncryptedSync(localState, config, "sync-pass-123", failingFetch);
    expect(result.ok).toBe(false);
    expect(result.queuedOffline).toBe(true);
  });

  it("pulls remote encrypted envelope, decrypts, and merges with local state", async () => {
    const localState: AppState = {
      ...defaultState,
      disclaimerAccepted: true,
      profile,
      log: [makeLog("local-1", 1000)],
    };
    const remoteState: AppState = {
      ...defaultState,
      disclaimerAccepted: true,
      profile,
      log: [makeLog("remote-2", 2000)],
    };

    let encryptedRemote = "";
    const captureFetch = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      encryptedRemote = String(init?.body || "");
      return new Response(null, { status: 200 });
    }) as unknown as typeof fetch;
    await pushEncryptedSync(remoteState, config, "sync-pass-123", captureFetch);

    const downloadFetch = vi.fn(async () => {
      return new Response(encryptedRemote, { status: 200 });
    }) as unknown as typeof fetch;

    const { mergedState, remoteFound } = await pullAndMergeEncryptedSync(
      localState,
      config,
      "sync-pass-123",
      downloadFetch,
    );
    expect(remoteFound).toBe(true);
    expect(mergedState.log.map((l) => l.id)).toEqual(["local-1", "remote-2"]);
    expect(createSyncEnvelope(mergedState).schemaVersion).toBe(1);
  });
});
