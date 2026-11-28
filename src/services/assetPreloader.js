const CRITICAL_ASSETS = [
  { url: "/models/push-up.glb", label: "Tuning your training space" },
];

const ASSET_CACHE_VERSION = "v2";
const ASSET_CACHE_NAME = `htf-critical-assets-${ASSET_CACHE_VERSION}`;
const PRELOAD_CACHE_KEY = `htf:critical-assets:${ASSET_CACHE_VERSION}`;
const LEGACY_PRELOAD_KEYS = ["htf:critical-assets:v1"];

export function hasCachedCriticalAssets() {
  try {
    return window.localStorage.getItem(PRELOAD_CACHE_KEY) === ASSET_CACHE_VERSION;
  } catch {
    return false;
  }
}

function markAssetsCached() {
  try {
    LEGACY_PRELOAD_KEYS.forEach((key) => window.localStorage.removeItem(key));
    window.localStorage.setItem(PRELOAD_CACHE_KEY, ASSET_CACHE_VERSION);
  } catch {
    // Storage may be unavailable in private browsing or restricted webviews.
  }
}

async function cleanupOldCaches() {
  if (!("caches" in window)) return;
  try {
    const names = await window.caches.keys();
    await Promise.all(
      names
        .filter((name) => name.startsWith("htf-critical-assets-") && name !== ASSET_CACHE_NAME)
        .map((name) => window.caches.delete(name)),
    );
  } catch {
    // Ignore Cache API cleanup errors in restricted webviews.
  }
}

export async function preloadCriticalAssets(onProgress, onStatus) {
  const canUseCacheApi = "caches" in window;
  let cache = null;
  if (canUseCacheApi) {
    try {
      cache = await window.caches.open(ASSET_CACHE_NAME);
    } catch {
      cache = null;
    }
  }

  if (hasCachedCriticalAssets()) {
    if (!cache) {
      onStatus?.("Your training space is ready");
      onProgress?.(100);
      return { failures: [], cached: true };
    }
    const matches = await Promise.all(CRITICAL_ASSETS.map(({ url }) => cache.match(url)));
    if (matches.every(Boolean)) {
      onStatus?.("Your training space is ready");
      onProgress?.(100);
      return { failures: [], cached: true };
    }
  }

  let completed = 0;
  const failures = [];
  onProgress?.(0);

  await Promise.all(CRITICAL_ASSETS.map(async ({ url, label }) => {
    onStatus?.(label);
    try {
      const response = await fetch(url, { cache: "no-cache" });
      if (!response.ok) throw new Error(`Asset request failed: ${response.status}`);
      const cacheCopy = cache ? response.clone() : null;
      const total = Number(response.headers.get("content-length")) || 0;
      let loaded = 0;
      if (response.body && total) {
        const reader = response.body.getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          loaded += value.byteLength;
          onProgress?.(Math.min(98, (loaded / total) * 100));
        }
      } else {
        await response.arrayBuffer();
      }
      if (cache && cacheCopy) {
        try {
          await cache.put(url, cacheCopy);
        } catch {
          // Ignore cache write failures (e.g. quota exceeded).
        }
      }
      completed += 1;
      onProgress?.((completed / CRITICAL_ASSETS.length) * 100);
    } catch (error) {
      failures.push({ url, error });
      completed += 1;
      onProgress?.((completed / CRITICAL_ASSETS.length) * 100);
    }
  }));

  if (!failures.length) {
    markAssetsCached();
    await cleanupOldCaches();
  }
  return { failures, cached: false };
}
