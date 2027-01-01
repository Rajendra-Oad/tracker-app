import { useEffect, useRef } from "react";
import type { AppTab, MobileView } from "../types";
import {
  consumeSpatialOrigin,
  getSpatialHistoryMetadata,
  runSpatialTransition,
} from "../lib/spatialMotion";

export type AppOverlay = "profile" | "profile-edit" | "setup" | "summary" | "history-detail" | null;

interface HistoryRouteState {
  trackerApp?: boolean;
  trackerRoot?: boolean;
  tab?: AppTab;
  mobileView?: MobileView;
  overlay?: AppOverlay;
  routeId?: string;
  originElementId?: string | null;
  returnOriginId?: string | null;
  returnScrollPosition?: number;
  returnRouteId?: string;
  scrollPosition?: number;
  activeTab?: AppTab;
  screenState?: HistoryScreenState;
}

export type HistoryScreenState = Record<string, string | number | boolean | null>;

export function buildPathForRoute(tab: AppTab, _mobileView: MobileView): string {
  if (tab === "plan") return "/plan";
  if (tab === "progress") return "/progress";
  return "/";
}

export function resolveRouteFromPath(
  pathname: string,
): { tab: AppTab; mobileView: MobileView } | null {
  const normalized = pathname.replace(/\/+$/, "") || "/";
  if (normalized === "/plan") return { tab: "plan", mobileView: "home" };
  if (normalized === "/progress") return { tab: "progress", mobileView: "home" };
  if (normalized === "/" || normalized === "/today") return { tab: "today", mobileView: "home" };
  return null;
}

/** Single coordinator for browser back history and URL paths across tabs, workout screens, and overlays. */
export function useAppHistory({
  enabled,
  tab,
  mobileView,
  overlay = null,
  screenState = {},
  onNavigate,
}: {
  enabled: boolean;
  tab: AppTab;
  mobileView: MobileView;
  overlay?: AppOverlay;
  screenState?: HistoryScreenState;
  onNavigate: (
    tab: AppTab,
    mobileView: MobileView,
    overlay: AppOverlay,
    screenState?: HistoryScreenState,
  ) => void;
}) {
  const readyRef = useRef(false);
  const poppingFromUiRef = useRef(false);
  const initialRouteRef = useRef({ tab, mobileView });
  const currentRouteRef = useRef({ tab, mobileView, overlay });
  currentRouteRef.current = { tab, mobileView, overlay };
  const onNavigateRef = useRef(onNavigate);
  const screenStateRef = useRef(screenState);
  const serializedScreenState = JSON.stringify({ ...screenState, mobileView, overlay });
  useEffect(() => {
    screenStateRef.current = JSON.parse(serializedScreenState) as HistoryScreenState;
  }, [serializedScreenState]);
  useEffect(() => {
    onNavigateRef.current = onNavigate;
  }, [onNavigate]);

  useEffect(() => {
    if (!enabled) return undefined;
    const previousScrollRestoration = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    if (!readyRef.current) {
      const pathRoute = resolveRouteFromPath(window.location.pathname);
      const initialTab = pathRoute ? pathRoute.tab : initialRouteRef.current.tab;
      const initialView = pathRoute ? pathRoute.mobileView : initialRouteRef.current.mobileView;
      const baseState: HistoryRouteState = {
        ...(window.history.state || {}),
        ...getSpatialHistoryMetadata(buildPathForRoute("today", "home"), "today", {
          ...screenStateRef.current,
          mobileView: "home",
          overlay: null,
        }),
        trackerApp: true,
        trackerRoot: true,
        tab: "today",
        mobileView: "home",
        overlay: null,
      };
      window.history.replaceState(baseState, "", buildPathForRoute("today", "home"));
      if (initialTab !== "today" || initialView !== "home") {
        window.history.pushState(
          {
            ...getSpatialHistoryMetadata(buildPathForRoute(initialTab, initialView), initialTab, {
              ...screenStateRef.current,
              mobileView: initialView,
              overlay: null,
            }),
            trackerApp: true,
            tab: initialTab,
            mobileView: initialView,
            overlay: null,
          },
          "",
          buildPathForRoute(initialTab, initialView),
        );
        if (
          pathRoute &&
          (pathRoute.tab !== initialRouteRef.current.tab ||
            pathRoute.mobileView !== initialRouteRef.current.mobileView)
        ) {
          onNavigateRef.current?.(pathRoute.tab, pathRoute.mobileView, null);
        }
      }
      readyRef.current = true;
    }

    const handleBack = (event: PopStateEvent) => {
      if (poppingFromUiRef.current) {
        poppingFromUiRef.current = false;
        return;
      }
      const nextState = event.state as HistoryRouteState | null;
      if (!nextState?.trackerApp) return;
      const currentRoute = currentRouteRef.current;
      const overlayOnlyChange =
        currentRoute.tab === (nextState.trackerRoot ? "today" : nextState.tab || "today") &&
        currentRoute.mobileView ===
          (nextState.trackerRoot ? "home" : nextState.mobileView || "home") &&
        currentRoute.overlay !== (nextState.overlay ?? null);
      const nextTab = nextState.trackerRoot ? "today" : nextState.tab || "today";
      const nextView = nextState.trackerRoot ? "home" : nextState.mobileView || "home";
      const tabOnlyChange =
        currentRoute.mobileView === "home" &&
        nextView === "home" &&
        currentRoute.tab !== nextTab &&
        !currentRoute.overlay &&
        !nextState.overlay;
      const update = () =>
        onNavigateRef.current?.(
          nextState.trackerRoot ? "today" : nextState.tab || "today",
          nextState.trackerRoot ? "home" : nextState.mobileView || "home",
          nextState.overlay ?? null,
          nextState.screenState,
        );
      if (overlayOnlyChange || tabOnlyChange) {
        // Overlay primitives and the tab panel own these local transitions.
        // A document capture would move the app shell and content a second time.
        update();
        return;
      }
      runSpatialTransition(update, "back", {
        restoreElementId: nextState.returnOriginId ?? undefined,
        scrollPosition: nextState.returnScrollPosition ?? nextState.scrollPosition,
      });
    };

    window.addEventListener("popstate", handleBack);
    return () => {
      window.removeEventListener("popstate", handleBack);
      window.history.scrollRestoration = previousScrollRestoration;
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !readyRef.current) return;
    const current = window.history.state as HistoryRouteState | null;
    const nextPath = buildPathForRoute(tab, mobileView);
    const origin = consumeSpatialOrigin();
    const routeScreenState = JSON.parse(serializedScreenState) as HistoryScreenState;
    const metadata = getSpatialHistoryMetadata(nextPath, tab, routeScreenState);
    if (origin && current?.trackerApp) {
      window.history.replaceState(
        {
          ...current,
          returnOriginId: origin.id,
          returnScrollPosition: origin.scrollPosition,
          returnRouteId: origin.routeId,
        },
        "",
        window.location.href,
      );
    }

    if (overlay !== null) {
      if (current?.trackerApp && current.overlay === overlay) return;
      if (current?.trackerApp && current.overlay) {
        window.history.replaceState(
          {
            ...current,
            ...metadata,
            trackerApp: true,
            tab,
            mobileView,
            overlay,
            originElementId: origin?.id ?? current.originElementId ?? null,
          },
          "",
          nextPath,
        );
        return;
      }
      window.history.pushState(
        {
          ...metadata,
          trackerApp: true,
          tab,
          mobileView,
          overlay,
          originElementId: origin?.id ?? null,
        },
        "",
        nextPath,
      );
      return;
    }

    if (current?.trackerApp && current.overlay) {
      poppingFromUiRef.current = true;
      window.history.back();
      return;
    }

    if (tab === "today" && mobileView === "home") {
      if (current?.trackerRoot && window.location.pathname === nextPath) return;
      window.history.replaceState(
        {
          ...metadata,
          trackerApp: true,
          trackerRoot: true,
          tab: "today",
          mobileView: "home",
          overlay: null,
          originElementId: origin?.id ?? null,
        },
        "",
        nextPath,
      );
      return;
    }
    const sameRoute = Boolean(
      current?.trackerApp &&
      current.tab === tab &&
      current.mobileView === mobileView &&
      !current.overlay,
    );
    if (sameRoute && JSON.stringify(current?.screenState ?? {}) === serializedScreenState) {
      return;
    }
    // Returning to a tab with a newly active workout updates that entry in
    // place. Pushing here would make Back reopen the same tab.
    if (sameRoute && mobileView === "home" && !origin) {
      window.history.replaceState({ ...current, screenState: routeScreenState }, "", nextPath);
      return;
    }
    if (sameRoute && !current?.screenState && !origin) {
      window.history.replaceState(
        { ...metadata, ...current, trackerApp: true, tab, mobileView, overlay: null },
        "",
        nextPath,
      );
      return;
    }
    window.history.pushState(
      {
        ...metadata,
        trackerApp: true,
        tab,
        mobileView,
        overlay: null,
        originElementId: origin?.id ?? null,
      },
      "",
      nextPath,
    );
  }, [enabled, tab, mobileView, overlay, serializedScreenState]);
}

/** Pushes a history entry when a modal/sheet opens so mobile Back closes it cleanly. */
export function useDialogBackHistory(open: boolean, onClose: () => void) {
  const pushedRef = useRef(false);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) {
      if (pushedRef.current) {
        pushedRef.current = false;
        window.history.back();
      }
      return undefined;
    }

    pushedRef.current = true;
    window.history.pushState(
      { ...(window.history.state || {}), trackerDialog: true },
      "",
      window.location.href,
    );

    const handlePopState = () => {
      if (!pushedRef.current) return;
      pushedRef.current = false;
      runSpatialTransition(() => onCloseRef.current(), "back");
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [open]);
}
