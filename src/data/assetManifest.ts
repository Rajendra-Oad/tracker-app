export type LoadingStageId =
  "experience" | "interface" | "workout-data" | "visual-assets" | "finalizing";

export const LOADING_STAGE_LABELS: Record<LoadingStageId, string> = {
  experience: "Preparing your experience",
  interface: "Loading interface",
  "workout-data": "Preparing workout data",
  "visual-assets": "Preparing visual assets",
  finalizing: "Finalizing",
};

export type AssetKind = "font" | "fonts-ready" | "image" | "chunk";

export interface StartupAssetItem {
  id: string;
  kind: AssetKind;
  stage: LoadingStageId;
  label: string;
  critical: boolean;
  src?: string;
  loadChunk?: () => Promise<unknown>;
}

export interface StartupManifestOptions {
  hasProfile: boolean;
  initialTab: "today" | "plan" | "progress";
}

const loadedAssetCache = new Set<string>();
const inflightAssetCache = new Map<string, Promise<void>>();

export function clearAssetPreloadCache() {
  loadedAssetCache.clear();
  inflightAssetCache.clear();
}

export function isAssetCached(id: string): boolean {
  return loadedAssetCache.has(id);
}

/**
 * Builds the critical startup asset manifest.
 * 3D `.glb` exercise models are intentionally excluded and lazy-loaded inside ExercisePlayer.
 */
export function buildStartupAssetManifest({
  hasProfile,
  initialTab,
}: StartupManifestOptions): StartupAssetItem[] {
  const initialRouteChunk: StartupAssetItem = !hasProfile
    ? {
        id: "chunk:profile-setup",
        kind: "chunk",
        stage: "workout-data",
        label: "Onboarding flow",
        critical: true,
        loadChunk: () => import("../components/onboarding/ProfileSetup"),
      }
    : initialTab === "plan"
      ? {
          id: "chunk:plan",
          kind: "chunk",
          stage: "workout-data",
          label: "Training plan",
          critical: true,
          loadChunk: () => import("../screens/Plan"),
        }
      : initialTab === "progress"
        ? {
            id: "chunk:progress",
            kind: "chunk",
            stage: "workout-data",
            label: "Progress charts",
            critical: true,
            loadChunk: () => import("../screens/ProgressCharts"),
          }
        : {
            id: "chunk:train-dashboard",
            kind: "chunk",
            stage: "workout-data",
            label: "Today's workout",
            critical: true,
            loadChunk: () => import("../screens/TrainDashboard"),
          };

  return [
    {
      id: "font:geist-var-400",
      kind: "font",
      stage: "interface",
      label: "Geist Variable Regular",
      critical: true,
      src: '400 16px "Geist Variable"',
    },
    {
      id: "font:geist-var-600",
      kind: "font",
      stage: "interface",
      label: "Geist Variable SemiBold",
      critical: true,
      src: '600 16px "Geist Variable"',
    },
    {
      id: "font:geist-var-700",
      kind: "font",
      stage: "interface",
      label: "Geist Variable Bold",
      critical: true,
      src: '700 16px "Geist Variable"',
    },
    {
      id: "font:geist-400",
      kind: "font",
      stage: "interface",
      label: "Geist Regular",
      critical: false,
      src: '400 16px "Geist"',
    },
    {
      id: "font:jakarta-600",
      kind: "font",
      stage: "interface",
      label: "Plus Jakarta Sans",
      critical: false,
      src: '600 16px "Plus Jakarta Sans"',
    },
    {
      id: "fonts:document-ready",
      kind: "fonts-ready",
      stage: "interface",
      label: "Typography system",
      critical: true,
    },
    initialRouteChunk,
    {
      id: "img:app-icon",
      kind: "image",
      stage: "visual-assets",
      label: "App icon",
      critical: false,
      src: "/icon-192.svg",
    },
    {
      id: "img:onboarding-male",
      kind: "image",
      stage: "visual-assets",
      label: "Male silhouette",
      critical: false,
      src: "/male_icon_smooth_rounded.svg",
    },
    {
      id: "img:onboarding-female",
      kind: "image",
      stage: "visual-assets",
      label: "Female silhouette",
      critical: false,
      src: "/female_icon_smooth_rounded.svg",
    },
  ];
}

function loadImageAsset(src: string, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }

    const img = new Image();
    let settled = false;

    const cleanup = () => {
      img.onload = null;
      img.onerror = null;
      signal?.removeEventListener("abort", onAbort);
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new DOMException("Aborted", "AbortError"));
    };

    img.onload = () => {
      if (settled) return;
      const finalize = () => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve();
      };
      if (typeof img.decode === "function") {
        img.decode().then(finalize).catch(finalize);
      } else {
        finalize();
      }
    };

    img.onerror = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error(`Failed to load image: ${src}`));
    };

    signal?.addEventListener("abort", onAbort, { once: true });
    img.src = src;

    if (img.complete && img.naturalWidth > 0 && !settled) {
      settled = true;
      cleanup();
      resolve();
    }
  });
}

async function loadFontAsset(fontSpec: string): Promise<void> {
  if (typeof document === "undefined" || !document.fonts?.load) {
    return;
  }
  const faces = await document.fonts.load(fontSpec);
  if (Array.isArray(faces) && faces.length === 0) {
    // Fallback check: wait for document.fonts.ready; if still unavailable, don't fake success if offline
    await document.fonts.ready;
  }
}

export function loadStartupAsset(item: StartupAssetItem, signal?: AbortSignal): Promise<void> {
  if (loadedAssetCache.has(item.id)) {
    return Promise.resolve();
  }

  const existing = inflightAssetCache.get(item.id);
  if (existing) {
    return existing;
  }

  const job = (async () => {
    if (signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }

    switch (item.kind) {
      case "font":
        if (!item.src) throw new Error(`Missing font descriptor for ${item.id}`);
        await loadFontAsset(item.src);
        break;
      case "fonts-ready":
        if (typeof document !== "undefined" && document.fonts?.ready) {
          await document.fonts.ready;
        }
        break;
      case "image":
        if (!item.src) throw new Error(`Missing image src for ${item.id}`);
        await loadImageAsset(item.src, signal);
        break;
      case "chunk":
        if (!item.loadChunk) throw new Error(`Missing chunk loader for ${item.id}`);
        await item.loadChunk();
        break;
    }

    loadedAssetCache.add(item.id);
  })().finally(() => {
    inflightAssetCache.delete(item.id);
  });

  inflightAssetCache.set(item.id, job);
  return job;
}
