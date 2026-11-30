import { useEffect, useRef } from "react";
import type { AppTab, MobileView } from "../types";

interface HistoryRouteState {
  trackerApp?: boolean;
  trackerRoot?: boolean;
  tab?: AppTab;
  mobileView?: MobileView;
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

/** Single coordinator for browser back history and URL paths across tabs and workout screens. */
export function useAppHistory({
  enabled,
  tab,
  mobileView,
  onNavigate,
}: {
  enabled: boolean;
  tab: AppTab;
  mobileView: MobileView;
  onNavigate: (tab: AppTab, mobileView: MobileView) => void;
}) {
  const readyRef = useRef(false);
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
      const baseState = {
        ...(window.history.state || {}),
        trackerApp: true,
        trackerRoot: true,
        tab: "today",
        mobileView: "home",
      };
      window.history.replaceState(baseState, "", buildPathForRoute("today", "home"));
      if (initialTab !== "today" || initialView !== "home") {
        window.history.pushState(
          { trackerApp: true, tab: initialTab, mobileView: initialView },
          "",
          buildPathForRoute(initialTab, initialView),
        );
        if (
          pathRoute &&
          (pathRoute.tab !== initialRouteRef.current.tab ||
            pathRoute.mobileView !== initialRouteRef.current.mobileView)
        ) {
          onNavigateRef.current?.(pathRoute.tab, pathRoute.mobileView);
        }
      }
      readyRef.current = true;
    }

    const handleBack = (event: PopStateEvent) => {
      const nextState = event.state as HistoryRouteState | null;
      if (!nextState?.trackerApp) return;
      if (nextState.trackerRoot) {
        onNavigateRef.current?.("today", "home");
        return;
      }
      onNavigateRef.current?.(nextState.tab || "today", nextState.mobileView || "home");
    };

    window.addEventListener("popstate", handleBack);
    return () => window.removeEventListener("popstate", handleBack);
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !readyRef.current) return;
    const current = window.history.state as HistoryRouteState | null;
    const nextPath = buildPathForRoute(tab, mobileView);
    if (tab === "today" && mobileView === "home") {
      if (current?.trackerRoot && window.location.pathname === nextPath) return;
      window.history.replaceState(
        { trackerApp: true, trackerRoot: true, tab: "today", mobileView: "home" },
        "",
        nextPath,
      );
      return;
    }
    if (current?.trackerApp && current.tab === tab && current.mobileView === mobileView) return;
    if (
      current?.trackerApp &&
      current.tab === tab &&
      current.mobileView !== "home" &&
      mobileView !== "home"
    ) {
      window.history.replaceState({ trackerApp: true, tab, mobileView }, "", nextPath);
      return;
    }
    window.history.pushState({ trackerApp: true, tab, mobileView }, "", nextPath);
  }, [enabled, tab, mobileView]);
}
