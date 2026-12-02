import { useEffect, useRef } from "react";
import type { AppTab, MobileView } from "../types";

export type AppOverlay = "profile" | "profile-edit" | "setup" | "summary" | "history-detail" | null;

interface HistoryRouteState {
  trackerApp?: boolean;
  trackerRoot?: boolean;
  tab?: AppTab;
  mobileView?: MobileView;
  overlay?: AppOverlay;
}

export function buildPathForRoute(tab: AppTab, mobileView: MobileView): string {
  if (mobileView === "exercise") return "/workout/exercise";
  if (mobileView === "exercise-list") return "/workout";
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
  onNavigate,
}: {
  enabled: boolean;
  tab: AppTab;
  mobileView: MobileView;
  overlay?: AppOverlay;
  onNavigate: (tab: AppTab, mobileView: MobileView, overlay: AppOverlay) => void;
}) {
  const readyRef = useRef(false);
  const poppingFromUiRef = useRef(false);
  const initialRouteRef = useRef({ tab, mobileView });
  const onNavigateRef = useRef(onNavigate);
  useEffect(() => {
    onNavigateRef.current = onNavigate;
  }, [onNavigate]);

  useEffect(() => {
    if (!enabled) return undefined;
    if (!readyRef.current) {
      const pathRoute = resolveRouteFromPath(window.location.pathname);
      const initialTab = pathRoute ? pathRoute.tab : initialRouteRef.current.tab;
      const initialView = pathRoute ? pathRoute.mobileView : initialRouteRef.current.mobileView;
      const baseState: HistoryRouteState = {
        ...(window.history.state || {}),
        trackerApp: true,
        trackerRoot: true,
        tab: "today",
        mobileView: "home",
        overlay: null,
      };
      window.history.replaceState(baseState, "", buildPathForRoute("today", "home"));
      if (initialTab !== "today" || initialView !== "home") {
        window.history.pushState(
          { trackerApp: true, tab: initialTab, mobileView: initialView, overlay: null },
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
      if (nextState.trackerRoot) {
        onNavigateRef.current?.("today", "home", nextState.overlay ?? null);
        return;
      }
      onNavigateRef.current?.(
        nextState.tab || "today",
        nextState.mobileView || "home",
        nextState.overlay ?? null,
      );
    };

    window.addEventListener("popstate", handleBack);
    return () => window.removeEventListener("popstate", handleBack);
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !readyRef.current) return;
    const current = window.history.state as HistoryRouteState | null;
    const nextPath = buildPathForRoute(tab, mobileView);

    if (overlay !== null) {
      if (current?.trackerApp && current.overlay === overlay) return;
      if (current?.trackerApp && current.overlay) {
        window.history.replaceState({ trackerApp: true, tab, mobileView, overlay }, "", nextPath);
        return;
      }
      window.history.pushState({ trackerApp: true, tab, mobileView, overlay }, "", nextPath);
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
        { trackerApp: true, trackerRoot: true, tab: "today", mobileView: "home", overlay: null },
        "",
        nextPath,
      );
      return;
    }
    if (
      current?.trackerApp &&
      current.tab === tab &&
      current.mobileView === mobileView &&
      !current.overlay
    ) {
      return;
    }
    if (
      current?.trackerApp &&
      current.tab === tab &&
      current.mobileView !== "home" &&
      mobileView !== "home"
    ) {
      window.history.replaceState(
        { trackerApp: true, tab, mobileView, overlay: null },
        "",
        nextPath,
      );
      return;
    }
    window.history.pushState({ trackerApp: true, tab, mobileView, overlay: null }, "", nextPath);
  }, [enabled, tab, mobileView, overlay]);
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
      onCloseRef.current();
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [open]);
}
