import { beforeEach, describe, expect, it } from "vitest";
import {
  buildStartupAssetManifest,
  clearAssetPreloadCache,
  isAssetCached,
  loadStartupAsset,
  type StartupAssetItem,
} from "../assetManifest";

describe("assetManifest", () => {
  beforeEach(() => {
    clearAssetPreloadCache();
  });

  it("never includes 3D GLB models in the startup manifest", () => {
    const manifest = buildStartupAssetManifest({ hasProfile: true, initialTab: "today" });
    expect(manifest.some((item) => item.src?.endsWith(".glb"))).toBe(false);
    expect(manifest.some((item) => item.id === "chunk:train-dashboard")).toBe(true);
  });

  it("selects the matching initial route chunk based on profile and tab", () => {
    const onboarding = buildStartupAssetManifest({ hasProfile: false, initialTab: "today" });
    expect(onboarding.some((item) => item.id === "chunk:profile-setup")).toBe(true);

    const plan = buildStartupAssetManifest({ hasProfile: true, initialTab: "plan" });
    expect(plan.some((item) => item.id === "chunk:plan")).toBe(true);

    const progress = buildStartupAssetManifest({ hasProfile: true, initialTab: "progress" });
    expect(progress.some((item) => item.id === "chunk:progress")).toBe(true);
  });

  it("caches succeeded chunk assets and propagates failures without caching", async () => {
    let calls = 0;
    const okChunk: StartupAssetItem = {
      id: "chunk:test-ok",
      kind: "chunk",
      stage: "workout-data",
      label: "Test chunk",
      critical: true,
      loadChunk: async () => {
        calls += 1;
      },
    };

    await loadStartupAsset(okChunk);
    await loadStartupAsset(okChunk);
    expect(calls).toBe(1);
    expect(isAssetCached("chunk:test-ok")).toBe(true);

    const badChunk: StartupAssetItem = {
      id: "chunk:test-fail",
      kind: "chunk",
      stage: "workout-data",
      label: "Broken chunk",
      critical: true,
      loadChunk: async () => {
        throw new Error("Network failure");
      },
    };

    await expect(loadStartupAsset(badChunk)).rejects.toThrow("Network failure");
    expect(isAssetCached("chunk:test-fail")).toBe(false);
  });

  it("assigns higher priority weights to route chunks and fonts than optional images", () => {
    const manifest = buildStartupAssetManifest({ hasProfile: true, initialTab: "today" });
    const chunk = manifest.find((item) => item.id === "chunk:train-dashboard");
    const font = manifest.find((item) => item.id === "fonts:document-ready");
    const img = manifest.find((item) => item.id === "img:app-icon");
    expect((chunk?.weight ?? 1) > (img?.weight ?? 1)).toBe(true);
    expect((font?.weight ?? 1) > (img?.weight ?? 1)).toBe(true);
  });
});
