import { describe, expect, it } from "vitest";
import { defaultState } from "../../app/appState";
import { appReducer } from "../../domain/sessionEngine";
import { getScheduledDayForSession } from "../../features/dashboard/utils/dashboardUtils";
import {
  decryptBackupPayload,
  encryptBackupPayload,
  isEncryptedBackupEnvelope,
} from "../backupCrypto";
import type { Profile } from "../../types";

const sampleProfile: Profile = {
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

describe("P3: Web Crypto backup encryption & custom weekly schedule", () => {
  it("encrypts and decrypts backup payloads with AES-256-GCM", async () => {
    const payload = JSON.stringify({ hello: "htf", count: 42 });
    const encrypted = await encryptBackupPayload(payload, "strong-pass-123");
    expect(isEncryptedBackupEnvelope(encrypted)).toBe(true);
    expect(encrypted).not.toContain("strong-pass-123");
    expect(encrypted).not.toContain("hello");

    const decrypted = await decryptBackupPayload(encrypted, "strong-pass-123");
    expect(decrypted).toBe(payload);
  });

  it("rejects wrong passphrase when decrypting", async () => {
    const encrypted = await encryptBackupPayload('{"ok":true}', "correct-pass");
    await expect(decryptBackupPayload(encrypted, "wrong-pass")).rejects.toThrow(
      /Incorrect passphrase/i,
    );
  });

  it("updates custom weekly schedule days in reducer and resolves scheduled days", () => {
    const withProfile = { ...defaultState, profile: sampleProfile };
    const updated = appReducer(withProfile, {
      type: "UPDATE_SCHEDULE",
      scheduleDays: [5, 1, 3, 1],
    });
    expect(updated.profile?.scheduleDays).toEqual([1, 3, 5]);
    expect(getScheduledDayForSession(0, 3, updated.profile?.scheduleDays)).toBe(1);
    expect(getScheduledDayForSession(1, 3, updated.profile?.scheduleDays)).toBe(3);
    expect(getScheduledDayForSession(2, 3, updated.profile?.scheduleDays)).toBe(5);
  });
});
