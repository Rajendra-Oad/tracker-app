import { useEffect, useRef } from "react";
import type { AppTab, MobileView } from "../types";

interface HistoryRouteState {
  trackerApp?: boolean;
  trackerRoot?: boolean;
  tab?: AppTab;
  mobileView?: MobileView;
}

/** Single coordinator for browser back history across tabs and workout screens. */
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
    const currentLocation = window.location.href;
    if (!readyRef.current) {
      const { tab: initialTab, mobileView: initialView } = initialRouteRef.current;
      const baseState = { ...(window.history.state || {}), trackerApp: true, trackerRoot: true, tab: "today", mobileView: "home" };
      window.history.replaceState(baseState, "", currentLocation);
      if (initialTab !== "today" || initialView !== "home") {
        window.history.pushState({ trackerApp: true, tab: initialTab, mobileView: initialView }, "", currentLocation);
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
    if (tab === "today" && mobileView === "home") {
      if (current?.trackerRoot) return;
      window.history.replaceState({ trackerApp: true, trackerRoot: true, tab: "today", mobileView: "home" }, "", window.location.href);
      return;
    }
    if (current?.trackerApp && current.tab === tab && current.mobileView === mobileView) return;
    if (current?.trackerApp && current.tab === tab && current.mobileView !== "home" && mobileView !== "home") {
      window.history.replaceState({ trackerApp: true, tab, mobileView }, "", window.location.href);
      return;
    }
    window.history.pushState({ trackerApp: true, tab, mobileView }, "", window.location.href);
  }, [enabled, tab, mobileView]);
}
