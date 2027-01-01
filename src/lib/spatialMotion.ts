import { flushSync } from "react-dom";

export type SpatialDirection = "forward" | "back";

export interface SpatialTransitionOptions {
  source?: HTMLElement | null;
  routeId?: string;
  restoreElementId?: string;
  scrollPosition?: number;
}

export interface SpatialHistoryMetadata {
  routeId: string;
  originElementId: string | null;
  scrollPosition: number;
  activeTab: string;
  screenState: Record<string, string | number | boolean | null>;
}

let transitionVersion = 0;
let activeTransition: { skipTransition?: () => void } | null = null;
let sharedId = 0;
let pendingOrigin: { id: string; routeId: string; scrollPosition: number } | null = null;

export function getStableElementId(element: HTMLElement): string {
  const existing = element.dataset.sharedElementId;
  if (existing) return existing;
  const id =
    element.id || element.dataset.originId || element.dataset.origin || `spatial-${++sharedId}`;
  element.dataset.originId = id;
  element.dataset.sharedElementId = id;
  return id;
}

export function consumeSpatialOrigin() {
  const origin = pendingOrigin;
  pendingOrigin = null;
  return origin;
}

export function getSpatialHistoryMetadata(
  routeId: string,
  activeTab: string,
  screenState: SpatialHistoryMetadata["screenState"] = {},
): SpatialHistoryMetadata {
  return {
    routeId,
    originElementId: null,
    scrollPosition: window.scrollY,
    activeTab,
    screenState,
  };
}

export function runSpatialTransition(
  update: () => void,
  direction: SpatialDirection,
  options: SpatialTransitionOptions = {},
): void {
  if (typeof document === "undefined") {
    update();
    return;
  }

  const version = ++transitionVersion;
  activeTransition?.skipTransition?.();
  activeTransition = null;
  const root = document.documentElement;
  delete root.dataset.spatialDirection;
  delete root.dataset.spatialTransition;
  delete root.dataset.spatialRestoring;

  // Remember the card for Back without lifting it out of its page snapshot.
  const source = options.source?.isConnected ? options.source : null;
  const origin = source
    ? {
        id: getStableElementId(source),
        routeId: options.routeId ?? location.pathname,
        scrollPosition: window.scrollY,
      }
    : null;

  const commit = (motion: "native" | "slide" | "none") => {
    if (version !== transitionVersion) return;
    if (options.restoreElementId) root.dataset.spatialRestoring = "true";
    pendingOrigin = origin;
    try {
      flushSync(update);
      if (motion !== "none") {
        // These elements are keyed/remounted on navigation. Suppress their
        // own entrances before the browser takes the destination snapshot.
        document
          .querySelectorAll<HTMLElement>(
            ".mobile-flow-shell, .mobile-player-shell, .mobile-player-workspace, .app-tab-panel",
          )
          .forEach((screen) => {
            screen.dataset.spatialEntered = "true";
          });
      }
      if (options.restoreElementId && options.scrollPosition !== undefined) {
        window.scrollTo({ top: options.scrollPosition, behavior: "instant" });
      }
      if (motion === "slide") {
        const screen = document.querySelector<HTMLElement>(
          ".mobile-flow-shell, .mobile-player-shell, .app-tab-panel",
        );
        screen?.animate?.(
          [
            { transform: `translateX(${direction === "forward" ? 24 : -24}px)` },
            { transform: "translateX(0)" },
          ],
          { duration: 240, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
        );
      }
    } finally {
      delete root.dataset.spatialRestoring;
    }
  };

  if (
    matchMedia("(prefers-reduced-motion: reduce)").matches ||
    (!source && !options.restoreElementId)
  ) {
    commit("none");
    return;
  }

  // WebKit can terminate the page while capturing the fixed player/list
  // during Back or a viewport resize. Animate the live destination there.
  const ua = navigator.userAgent;
  const webKit = /AppleWebKit/.test(ua) && !/(?:Chrome|Chromium)\//.test(ua);
  if (!document.startViewTransition || webKit) {
    commit("slide");
    return;
  }

  const cleanup = () => {
    if (version !== transitionVersion) return;
    delete root.dataset.spatialDirection;
    delete root.dataset.spatialTransition;
    activeTransition = null;
  };
  root.dataset.spatialDirection = direction;
  root.dataset.spatialTransition = String(version);
  try {
    const transition = document.startViewTransition(() => commit("native"));
    activeTransition = transition;
    void transition.finished.then(cleanup, cleanup);
  } catch {
    cleanup();
    commit("slide");
  }
}
