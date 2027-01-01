import {
  lazy,
  Suspense,
  useCallback,
  useLayoutEffect,
  useEffect,
  useReducer,
  useRef,
  useState,
  type ComponentType,
} from "react";
import { PlanGenerationScreen } from "./components/onboarding/PlanGenerationScreen";
import { EXERCISES } from "./data/training";
// Commit both workout shells in the navigation snapshot. The 3D scene
// and its model still load on demand inside the mounted player.
import { ExercisePlayer } from "./screens/ExercisePlayer";
import { SessionExercises } from "./screens/SessionExercises";
import {
  defaultState,
  loadState,
  parseImportedState,
  STORAGE_KEY,
  STORAGE_VERSION,
} from "./app/appState";
import { mergeImportedState } from "./app/backupMerge";
import { clearAppDb, readBootMeta, saveRecoveryBackupToDb } from "./db/htfDb";
import { Button } from "./components/ui/button";
import { Classic } from "./components/classic";
import { AssetLoadingScreen } from "./components/loading/AssetLoadingScreen";
import { BackupReminderBanner } from "./components/ui/BackupReminderBanner";
import { CookieConsentBanner } from "./components/ui/CookieConsentBanner";
import { IosInstallBanner } from "./components/ui/IosInstallBanner";
import { PwaUpdateToast } from "./components/ui/PwaUpdateToast";
import { Nav } from "./components/navigation/AppNavigation";
import {
  clearCookieConsent,
  getCookieConsent,
  hasWarmBootCache,
  markWarmBootCache,
  setCookieConsent,
  type CookieConsentChoice,
} from "./lib/cookieConsent";
import {
  dismissBackupReminder,
  dismissIosInstallPrompt,
  markBackupCompleted,
  requestPersistentStorage,
  shouldShowBackupReminder,
  shouldShowIosInstallPrompt,
} from "./lib/storagePersistence";
import { HealthDisclaimerScreen } from "./components/onboarding/HealthDisclaimerScreen";
import {
  HistoryDetailDialog,
  LeaveSessionDialog,
  StaleSessionDialog,
  SwitchSessionDialog,
} from "./components/workout/WorkoutDialogs";
import {
  appReducer,
  completeMobileSet as computeCompleteSet,
  finishSession as computeFinishSession,
} from "./domain/sessionEngine";
import {
  BODY_PARTS,
  dateKey,
  exercisesForBodyPart,
  getMuscleTone,
  LEVEL_NAMES,
  startOfWeek,
} from "./features/dashboard/utils/dashboardUtils";
import {
  applyPlanOverride,
  buildExercisesForIds,
  getPlanWeek,
  getSessionPlanIds,
  STALE_WORKOUT_MS,
} from "./features/workout/utils/workoutSession";
import { useAppHistory, type AppOverlay } from "./hooks/useAppHistory";
import { useAppPersistence } from "./hooks/useAppPersistence";
import { useSwipeDismiss } from "./hooks/useSwipeDismiss";
import { useWorkoutReminders } from "./hooks/useWorkoutReminders";
import { runSpatialTransition, type SpatialDirection } from "./lib/spatialMotion";
import type {
  AppState,
  AppTab,
  BodyPartDefinition,
  LogEntry,
  MobileView,
  ResolvedExercise,
  UndoSetSnapshot,
  WorkoutSummaryData,
} from "./types";

function lazyNamed<TProps>(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- TODO(type): generic lazy named export loader
  loader: () => Promise<Record<string, ComponentType<any>>>,
  name: string,
) {
  return lazy(() => loader().then((mod) => ({ default: mod[name] as ComponentType<TProps> })));
}

const TrainDashboard = lazyNamed<
  Parameters<(typeof import("./screens/TrainDashboard"))["TrainDashboard"]>[0]
>(() => import("./screens/TrainDashboard"), "TrainDashboard");
const Plan = lazyNamed<Parameters<(typeof import("./screens/Plan"))["Plan"]>[0]>(
  () => import("./screens/Plan"),
  "Plan",
);
const ProgressView = lazyNamed<
  Parameters<(typeof import("./screens/ProgressCharts"))["ProgressView"]>[0]
>(() => import("./screens/ProgressCharts"), "ProgressView");
const ProfileSetup = lazyNamed<
  Parameters<(typeof import("./components/onboarding/ProfileSetup"))["ProfileSetup"]>[0]
>(() => import("./components/onboarding/ProfileSetup"), "ProfileSetup");
const ProfileDialog = lazyNamed<
  Parameters<(typeof import("./screens/ProfileDialog"))["ProfileDialog"]>[0]
>(() => import("./screens/ProfileDialog"), "ProfileDialog");
const ProfileEdit = lazyNamed<
  Parameters<(typeof import("./screens/ProfileEdit"))["ProfileEdit"]>[0]
>(() => import("./screens/ProfileEdit"), "ProfileEdit");
const WorkoutSummary = lazyNamed<
  Parameters<(typeof import("./screens/WorkoutSummary"))["WorkoutSummary"]>[0]
>(() => import("./screens/WorkoutSummary"), "WorkoutSummary");

type PendingSwitchTarget =
  | { type: "session"; sessionIndex: number; label: string }
  | { type: "bodyPart"; part: BodyPartDefinition; label: string };

const TAB_ORDER: Record<AppTab, number> = { today: 0, plan: 1, progress: 2 };

function ScreenLoadingFallback({ fullScreen = false }: { fullScreen?: boolean }) {
  return (
    <div
      className={
        fullScreen
          ? "flex min-h-dvh w-full items-center justify-center bg-page text-muted-foreground"
          : "flex min-h-[calc(100dvh-5rem)] w-full items-center justify-center bg-page text-muted-foreground"
      }
    >
      <Classic className="size-6" />
    </div>
  );
}

function StorageErrorBanner({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  const { ref, swipeState, triggerDismiss, swipeProps } = useSwipeDismiss({
    edge: "top",
    onDismiss,
  });

  return (
    <div
      ref={ref}
      className={`mobile-storage-banner swipe-dismissible ${swipeState ? `swipe-${swipeState}` : ""}`}
      role="alert"
      {...swipeProps}
    >
      <span>{message}</span>
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="h-8 w-8 rounded-lg"
        aria-label="Dismiss storage notice"
        onClick={() => triggerDismiss(0, -1)}
      >
        ×
      </Button>
    </div>
  );
}

function AppContent() {
  const [state, dispatch] = useReducer(appReducer, undefined, loadState);
  const [mountNowMs] = useState(() => Date.now());
  const [planGenerating, setPlanGenerating] = useState(false);
  const [resolvedTheme, setResolvedTheme] = useState<"light" | "dark">(() =>
    document.documentElement.dataset.theme === "light" ? "light" : "dark",
  );
  const [setupOpen, setSetupOpen] = useState(() =>
    Boolean(state.profile && !String(state.profile.name || "").trim()),
  );
  const [sessionSummary, setSessionSummary] = useState<WorkoutSummaryData | null>(null);
  const [selectedHistoryEntry, setSelectedHistoryEntry] = useState<LogEntry | null>(null);
  const [mobileProfileOpen, setMobileProfileOpen] = useState(false);
  const [mobileProfileEditOpen, setMobileProfileEditOpen] = useState(false);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [stalePromptOpen, setStalePromptOpen] = useState(() =>
    Boolean(
      !state?._newerVersion &&
      state?.profile &&
      state?.lastSetAt &&
      Object.values(state?.sets || {}).some((val) => Number(val) > 0) &&
      Date.now() - state.lastSetAt > STALE_WORKOUT_MS,
    ),
  );
  const [pendingSwitchTarget, setPendingSwitchTarget] = useState<PendingSwitchTarget | null>(null);
  const [warmupOpen, setWarmupOpen] = useState(false);
  const [storageError, setStorageError] = useState("");
  const [navDirection, setNavDirection] = useState<"forward" | "back">("forward");
  const [tabDirection, setTabDirection] = useState<"forward" | "back">("forward");
  const [undoToast, setUndoToast] = useState<UndoSetSnapshot | null>(null);
  const [cookieConsent, setCookieConsentState] = useState<CookieConsentChoice | null>(() =>
    getCookieConsent(),
  );
  const [iosInstallDismissed, setIosInstallDismissed] = useState(
    () => !shouldShowIosInstallPrompt(),
  );
  const [backupReminderAckCount, setBackupReminderAckCount] = useState(0);
  const scrollPositionsRef = useRef(new Map<string, number>());
  const [guestExplore, setGuestExplore] = useState(() => {
    try {
      return window.sessionStorage.getItem("htf-guest-explore") === "1";
    } catch {
      return false;
    }
  });
  const undoTimerRef = useRef<number | null>(null);

  const handleCookieConsent = useCallback((choice: CookieConsentChoice) => {
    setCookieConsent(choice);
    setCookieConsentState(choice);
  }, []);

  const openProfile = useCallback(() => {
    // Profile is a local drawer. Its Drawer primitive owns the panel and
    // backdrop motion; a document View Transition would animate both layers.
    setMobileProfileOpen(true);
  }, []);

  const tab = state.tab || "today";
  const mobileView = state.mobileView || "home";
  const activeSession = Number.isInteger(state.activeSession) ? state.activeSession : 0;
  const mobileSessionIndex = Number.isInteger(state.mobileSessionIndex)
    ? state.mobileSessionIndex
    : 0;
  const mobileBodyPart = state.mobileBodyPartName
    ? BODY_PARTS.find((part) => part.name === state.mobileBodyPartName) || null
    : null;
  const mobileExerciseId = state.mobileExerciseId || null;

  const updateSetupState = useCallback((updater: (prev: AppState) => AppState) => {
    dispatch({ type: "APPLY_SETUP_UPDATE", updater });
  }, []);

  const setTab = useCallback(
    (nextTab: AppTab, _source?: HTMLElement) => {
      const direction: SpatialDirection = TAB_ORDER[nextTab] < TAB_ORDER[tab] ? "back" : "forward";
      setTabDirection(direction);
      // Tabs have a persistent app shell and a local content transition. A
      // document View Transition also moves the header and bottom navigation.
      dispatch({ type: "SET_TAB", tab: nextTab });
    },
    [tab],
  );

  const activeOverlay: AppOverlay = setupOpen
    ? "setup"
    : mobileProfileEditOpen
      ? "profile-edit"
      : sessionSummary
        ? "summary"
        : mobileProfileOpen
          ? "profile"
          : selectedHistoryEntry
            ? "history-detail"
            : null;

  const handleHistoryNavigate = useCallback(
    (
      nextTab: AppTab,
      nextView: MobileView,
      nextOverlay: AppOverlay,
      screenState?: Record<string, string | number | boolean | null>,
    ) => {
      const direction: SpatialDirection =
        TAB_ORDER[nextTab] < TAB_ORDER[tab] ||
        (nextTab === tab &&
          (nextView === "home" || (mobileView === "exercise" && nextView === "exercise-list")))
          ? "back"
          : "forward";
      setTabDirection(direction);
      dispatch({ type: "HISTORY_NAVIGATE", tab: nextTab, mobileView: nextView, screenState });
      setSetupOpen(nextOverlay === "setup");
      setMobileProfileEditOpen(nextOverlay === "profile-edit");
      setMobileProfileOpen(nextOverlay === "profile");
      if (nextOverlay !== "summary") setSessionSummary(null);
      if (nextOverlay !== "history-detail") setSelectedHistoryEntry(null);
    },
    [tab, mobileView],
  );

  // Only full pages replace the document scroll position. Drawers keep their parent in place.
  const routeKey =
    activeOverlay === "profile-edit" || activeOverlay === "summary" || activeOverlay === "setup"
      ? activeOverlay
      : `${tab}:${mobileView}`;

  useLayoutEffect(() => {
    const positions = scrollPositionsRef.current;
    const savedScroll = positions.get(routeKey) ?? 0;
    if (!document.documentElement.hasAttribute("data-spatial-restoring")) {
      window.scrollTo({ top: savedScroll, behavior: "instant" });
    }
    return () => {
      positions.set(routeKey, window.scrollY);
    };
  }, [routeKey]);

  useAppHistory({
    enabled: Boolean(state.profile),
    tab,
    mobileView,
    overlay: activeOverlay,
    screenState: {
      activeSession,
      mobileSessionIndex,
      mobileBodyPartName: state.mobileBodyPartName,
      mobileExerciseId,
    },
    onNavigate: handleHistoryNavigate,
  });

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const themeColor = document.querySelector('meta[name="theme-color"]');
    const applyTheme = () => {
      const theme: "light" | "dark" =
        state.theme === "system" ? (media.matches ? "dark" : "light") : state.theme;
      setResolvedTheme(theme);
      document.documentElement.dataset.theme = theme;
      document.documentElement.dataset.themePreference = state.theme;
      document.documentElement.style.colorScheme = theme;
      themeColor?.setAttribute("content", theme === "light" ? "#FFFFFF" : "#1c1c1c");
      document
        .querySelector('meta[name="apple-mobile-web-app-status-bar-style"]')
        ?.setAttribute("content", theme === "light" ? "default" : "black-translucent");
      document
        .querySelector<HTMLLinkElement>('link[rel="manifest"]')
        ?.setAttribute(
          "href",
          theme === "light" ? "/manifest-light.webmanifest" : "/manifest.json",
        );
    };
    applyTheme();
    if (state.theme !== "system") return;
    media.addEventListener("change", applyTheme);
    return () => media.removeEventListener("change", applyTheme);
  }, [state.theme]);

  const handleStorageError = useCallback((msg: string) => {
    setStorageError((prev) => (prev === msg ? prev : msg));
  }, []);
  const handleClearConsent = useCallback(() => {
    setCookieConsentState(null);
  }, []);

  const { notifyReset } = useAppPersistence({
    state,
    dispatch,
    onStorageError: handleStorageError,
    onClearConsent: handleClearConsent,
  });

  useWorkoutReminders(state.profile, state.log);

  const hasProfile = Boolean(state.profile);
  useEffect(() => {
    if (!hasProfile) return;
    void requestPersistentStorage();
  }, [hasProfile]);

  // Warm-prefetch secondary tab chunks during browser idle time (skip on Data Saver)
  useEffect(() => {
    if (!hasProfile) return undefined;
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (conn?.saveData) return undefined;
    const prefetch = () => {
      void import("./screens/Plan");
      void import("./screens/ProgressCharts");
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === "function") {
      const id = w.requestIdleCallback(prefetch, { timeout: 2500 });
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(prefetch, 1200);
    return () => window.clearTimeout(timer);
  }, [hasProfile]);

  useEffect(() => {
    const pauseActiveHold = () => {
      dispatch({ type: "PAUSE_ACTIVE_HOLD", now: Date.now() });
    };
    const handleVisibility = () => {
      if (document.visibilityState === "hidden") pauseActiveHold();
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, []);

  useEffect(
    () => () => {
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    },
    [],
  );

  const sessionTarget = Math.min(6, Math.max(3, Number(state.profile?.frequency) || 3));
  const planWeek = getPlanWeek(state);
  const weekStart = startOfWeek(new Date());
  const currentWeekLogs = state.log.filter((entry) => new Date(entry.d) >= weekStart);
  const plannedWeekLogs = currentWeekLogs.filter((entry) => entry.kind !== "body-part");
  const nextOpenSession =
    Array.from({ length: sessionTarget }, (_, index) => index).find(
      (index) => !plannedWeekLogs.some((entry) => entry.session === index),
    ) ?? 0;
  const historyEntries = [...state.log].sort(
    (a, b) => new Date(b.d).getTime() - new Date(a.d).getTime(),
  );
  const planExercises = buildExercisesForIds(
    getSessionPlanIds(state, mobileSessionIndex),
    state.planOverrides,
    state.exerciseLevels,
    planWeek,
    state.customExercises || [],
  );

  const activeLoggedSetsCount = Object.values(state.sets || {}).filter(
    (val) => Number(val) > 0,
  ).length;
  const hasActiveWorkout = Boolean(state.start || activeLoggedSetsCount > 0);
  const activeWorkoutLabel = state.mobileBodyPartName || `Session ${mobileSessionIndex + 1}`;

  const resetAndStartWorkout = (patch: Partial<AppState>, source?: HTMLElement) => {
    setWarmupOpen(false);
    setUndoToast(null);
    setPendingSwitchTarget(null);
    runSpatialTransition(() => dispatch({ type: "START_WORKOUT", patch }), "forward", { source });
  };

  const resumeMobileWorkout = (source?: HTMLElement) => {
    runSpatialTransition(() => dispatch({ type: "RESUME_WORKOUT" }), "forward", { source });
  };

  const openMobileSession = (sessionIndex: number, source?: HTMLElement) => {
    if (hasActiveWorkout) {
      if (!state.mobileBodyPartName && mobileSessionIndex === sessionIndex) {
        runSpatialTransition(() => dispatch({ type: "RESUME_WORKOUT" }), "forward", { source });
        return;
      }
      setPendingSwitchTarget({
        type: "session",
        sessionIndex,
        label: `Session ${sessionIndex + 1}`,
      });
      return;
    }
    resetAndStartWorkout(
      {
        activeSession: sessionIndex,
        mobileSessionIndex: sessionIndex,
        mobileBodyPartName: null,
      },
      source,
    );
  };

  const openMobileBodyPart = (part: BodyPartDefinition, source?: HTMLElement) => {
    if (hasActiveWorkout) {
      if (state.mobileBodyPartName === part.name) {
        runSpatialTransition(() => dispatch({ type: "RESUME_WORKOUT" }), "forward", { source });
        return;
      }
      setPendingSwitchTarget({ type: "bodyPart", part, label: part.name });
      return;
    }
    resetAndStartWorkout(
      {
        activeSession: nextOpenSession,
        mobileSessionIndex: nextOpenSession,
        mobileBodyPartName: part.name,
      },
      source,
    );
  };

  const openMobileExercise = (exerciseId: string, source?: HTMLElement) => {
    setNavDirection("forward");
    runSpatialTransition(() => dispatch({ type: "OPEN_EXERCISE", exerciseId }), "forward", {
      source,
    });
  };

  const navigateBack = (fallback: () => void) => {
    const route = window.history.state as { trackerApp?: boolean; trackerRoot?: boolean } | null;
    if (route?.trackerApp && !route.trackerRoot) window.history.back();
    else fallback();
  };

  const changeExerciseLevel = (exerciseId: string, nextLevel: number) => {
    dispatch({ type: "CHANGE_EXERCISE_LEVEL", exerciseId, nextLevel });
  };

  const exerciseCatalog = state.customExercises?.length
    ? [...EXERCISES, ...state.customExercises]
    : EXERCISES;
  const rawActiveExercise = mobileExerciseId
    ? exerciseCatalog.find((item) => item.id === mobileExerciseId)
    : null;
  const activeExercise = rawActiveExercise
    ? applyPlanOverride(rawActiveExercise, state.planOverrides, state.exerciseLevels, planWeek)
    : null;
  const activeTotalSets = activeExercise?.setsCount || 3;
  const activeSetIndex = activeExercise
    ? (Array.from({ length: activeTotalSets }, (_, index) => index).find(
        (index) => !state.sets[`${activeExercise.id}-${index}`],
      ) ?? activeTotalSets)
    : 0;

  const completeMobileSet = (repsValue: number, weightValue?: number) => {
    if (!activeExercise || activeSetIndex >= activeTotalSets) return;
    const sessionExercises = (mobileBodyPart ? exercisesForBodyPart(mobileBodyPart) : planExercises)
      .map((item) => applyPlanOverride(item, state.planOverrides, state.exerciseLevels, planWeek))
      .filter((item): item is ResolvedExercise => Boolean(item));
    const loggedAt = Date.now();
    const payload = {
      exerciseId: activeExercise.id,
      setIndex: activeSetIndex,
      repsValue,
      weightValue,
      sessionExercises,
      now: loggedAt,
    };
    const { loggedSet } = computeCompleteSet(state, payload);
    if (!loggedSet) return;
    dispatch({ type: "COMPLETE_SET", ...payload });
    setUndoToast(loggedSet);
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    undoTimerRef.current = window.setTimeout(() => setUndoToast(null), 5000);
  };

  const undoLastSet = () => {
    if (!undoToast?.key) return;
    const snapshot = undoToast;
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    setUndoToast(null);
    dispatch({ type: "UNDO_SET", snapshot });
  };

  const discardSession = () => {
    setLeaveConfirmOpen(false);
    setStalePromptOpen(false);
    setUndoToast(null);
    dispatch({ type: "DISCARD_SESSION" });
  };

  const finishSession = () => {
    setLeaveConfirmOpen(false);
    setUndoToast(null);
    const completedAt = Date.now();
    const id =
      globalThis.crypto?.randomUUID?.() ||
      `${completedAt}-${Math.random().toString(36).slice(2, 8)}`;
    const { summary } = computeFinishSession(state, { completedAt, id });
    dispatch({ type: "FINISH_SESSION", completedAt, id });
    if (summary) runSpatialTransition(() => setSessionSummary(summary), "forward");
  };

  const exportBackup = () => {
    const payload = JSON.stringify({ ...state, _version: STORAGE_VERSION }, null, 2);
    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `htf-backup-${dateKey(new Date())}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    markBackupCompleted(state.log.length);
    setBackupReminderAckCount(state.log.length);
  };

  const importBackup = (rawText: string, mode: "merge" | "replace" = "replace") => {
    const result = parseImportedState(rawText);
    if (result.error || !result.state) return { error: result.error };
    void saveRecoveryBackupToDb(JSON.stringify({ ...state, _version: STORAGE_VERSION }));
    const nextState = mode === "merge" ? mergeImportedState(state, result.state) : result.state;
    dispatch({ type: "IMPORT_STATE", nextState });
    return { ok: true };
  };

  const logout = () => {
    notifyReset();
    void clearAppDb();
    clearCookieConsent();
    setCookieConsentState(null);
    dispatch({ type: "RESET_ALL" });
    setSetupOpen(false);
    setSessionSummary(null);
    setSelectedHistoryEntry(null);
    setMobileProfileOpen(false);
  };

  const finishPlanGeneration = useCallback(() => setPlanGenerating(false), []);

  const storageBanner = storageError ? (
    <StorageErrorBanner message={storageError} onDismiss={() => setStorageError("")} />
  ) : null;

  if (state?._newerVersion) {
    const downloadRawBackup = () => {
      try {
        const raw = localStorage.getItem(STORAGE_KEY) || "";
        const blob = new Blob([raw], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = `htf-backup-v${state._newerVersion}-${dateKey(new Date())}.json`;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        URL.revokeObjectURL(url);
      } catch {
        // Ignore download failure
      }
    };
    return (
      <main className="mobile-status-screen" role="alert">
        <section className="mobile-status-card">
          <h1>Update required</h1>
          <p>
            Your saved workout data (v{state._newerVersion}) was created by a newer version of HTF
            than this app supports (v{STORAGE_VERSION}). Existing data was kept untouched so nothing
            is lost.
          </p>
          <div className="mobile-status-actions">
            <Button
              type="button"
              className="h-10 px-5 rounded-xl font-medium"
              onClick={() => window.location.reload()}
            >
              Reload app
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="h-10 px-5 rounded-xl font-medium"
              onClick={downloadRawBackup}
            >
              Download raw backup
            </Button>
          </div>
        </section>
      </main>
    );
  }

  if (!state.disclaimerAccepted) {
    return (
      <>
        {storageBanner}
        <HealthDisclaimerScreen
          onAccept={(choice) => {
            handleCookieConsent(choice);
            dispatch({ type: "ACCEPT_DISCLAIMER" });
          }}
        />
      </>
    );
  }

  if (!state.profile && !guestExplore) {
    return (
      <>
        {storageBanner}
        <ProfileSetup
          state={state}
          setState={updateSetupState}
          onCancel={() => setTab("today")}
          onComplete={() => {
            setGuestExplore(false);
            setPlanGenerating(true);
          }}
          onSkip={() => {
            try {
              window.sessionStorage.setItem("htf-guest-explore", "1");
            } catch {
              // Ignore storage errors
            }
            setGuestExplore(true);
          }}
        />
      </>
    );
  }
  if (planGenerating) {
    return (
      <>
        {storageBanner}
        <PlanGenerationScreen
          frequency={state.profile?.frequency}
          onFinished={finishPlanGeneration}
        />
      </>
    );
  }
  if (setupOpen) {
    return (
      <>
        {storageBanner}
        <ProfileSetup
          state={state}
          setState={updateSetupState}
          nameOnly={Boolean(state.profile && !String(state.profile.name || "").trim())}
          onCancel={() => setSetupOpen(false)}
          onComplete={() => setSetupOpen(false)}
        />
      </>
    );
  }
  if (mobileProfileEditOpen && state.profile) {
    return (
      <>
        {storageBanner}
        <ProfileEdit
          profile={state.profile}
          onBack={() => setMobileProfileEditOpen(false)}
          onSave={(nextProfile) => {
            dispatch({ type: "UPDATE_PROFILE", nextProfile });
            setMobileProfileEditOpen(false);
          }}
        />
      </>
    );
  }
  if (sessionSummary) {
    return (
      <>
        {storageBanner}
        <WorkoutSummary
          summary={sessionSummary}
          currentTrack={state.track}
          onUpgradeTrack={(nextTrack) => dispatch({ type: "UPGRADE_TRACK", nextTrack })}
          onApplyExerciseProgression={changeExerciseLevel}
          onDone={() => setSessionSummary(null)}
          onViewProgress={() => {
            setSessionSummary(null);
            setTab("progress");
          }}
        />
      </>
    );
  }

  const switchDialog = (
    <SwitchSessionDialog
      open={Boolean(pendingSwitchTarget)}
      currentLabel={activeWorkoutLabel}
      nextLabel={pendingSwitchTarget?.label || "new workout"}
      loggedSetsCount={activeLoggedSetsCount}
      onKeepCurrent={() => {
        setPendingSwitchTarget(null);
        resumeMobileWorkout();
      }}
      onConfirmSwitch={() => {
        const target = pendingSwitchTarget;
        if (!target) return;
        if (target.type === "session") {
          resetAndStartWorkout({
            activeSession: target.sessionIndex,
            mobileSessionIndex: target.sessionIndex,
            mobileBodyPartName: null,
          });
        } else {
          resetAndStartWorkout({
            activeSession: nextOpenSession,
            mobileSessionIndex: nextOpenSession,
            mobileBodyPartName: target.part.name,
          });
        }
      }}
    />
  );

  const leaveDialog = (
    <LeaveSessionDialog
      open={leaveConfirmOpen}
      loggedSetsCount={activeLoggedSetsCount}
      onKeepTraining={() => setLeaveConfirmOpen(false)}
      onSaveAndPause={() => {
        setLeaveConfirmOpen(false);
        dispatch({ type: "SAVE_AND_PAUSE", now: Date.now() });
      }}
      onDiscard={discardSession}
    />
  );

  const staleHoursAgo = state.lastSetAt
    ? Math.max(6, Math.round((mountNowMs - state.lastSetAt) / (60 * 60 * 1000)))
    : 6;
  const staleDialog = (
    <StaleSessionDialog
      open={stalePromptOpen && hasActiveWorkout}
      workoutLabel={activeWorkoutLabel}
      loggedSetsCount={activeLoggedSetsCount}
      hoursAgo={staleHoursAgo}
      onResume={() => {
        setStalePromptOpen(false);
        resumeMobileWorkout();
      }}
      onDiscard={discardSession}
    />
  );

  if (tab === "today" && mobileView === "exercise-list") {
    const exercises = mobileBodyPart
      ? exercisesForBodyPart(mobileBodyPart)
          .map((exercise) =>
            applyPlanOverride(exercise, state.planOverrides, state.exerciseLevels, planWeek),
          )
          .filter((exercise): exercise is ResolvedExercise => Boolean(exercise))
      : planExercises;
    return (
      <>
        {storageBanner}
        <SessionExercises
          title={mobileBodyPart ? mobileBodyPart.name : `Session ${mobileSessionIndex + 1}`}
          subtitle={
            mobileBodyPart
              ? "Body part exercises"
              : `Week ${planWeek} · ${LEVEL_NAMES[state.track]} plan`
          }
          exercises={exercises}
          sets={state.sets}
          warmup={state.warmupSession || defaultState.warmupSession}
          warmupOpen={warmupOpen}
          onWarmupOpenChange={setWarmupOpen}
          onChangeWarmup={(updater) => dispatch({ type: "CHANGE_WARMUP", updater })}
          onBack={() => navigateBack(() => dispatch({ type: "CLOSE_EXERCISE_LIST" }))}
          onOpenExercise={openMobileExercise}
          onFinish={() => {
            if (activeLoggedSetsCount > 0) finishSession();
            else if (state.start) setLeaveConfirmOpen(true);
            else discardSession();
          }}
        />
        {leaveDialog}
        {staleDialog}
      </>
    );
  }

  if (tab === "today" && mobileView === "exercise" && activeExercise) {
    const sessionExercises = mobileBodyPart
      ? exercisesForBodyPart(mobileBodyPart)
          .map((exercise) =>
            applyPlanOverride(exercise, state.planOverrides, state.exerciseLevels, planWeek),
          )
          .filter((exercise): exercise is ResolvedExercise => Boolean(exercise))
      : planExercises;
    const currentIndex = sessionExercises.findIndex((item) => item.id === activeExercise.id);
    const isExerciseComplete = (item: ResolvedExercise) => {
      const count = item.setsCount || 3;
      return Array.from({ length: count }, (_, idx) => idx).every((idx) =>
        Boolean(state.sets[`${item.id}-${idx}`]),
      );
    };
    const nextExercise =
      sessionExercises.slice(currentIndex + 1).find((item) => !isExerciseComplete(item)) ||
      sessionExercises
        .slice(0, Math.max(0, currentIndex))
        .find((item) => !isExerciseComplete(item)) ||
      null;

    const previousStep = state.workoutHistory?.[state.workoutHistory.length - 1];
    const previousExerciseName =
      previousStep?.mobileView === "exercise" && previousStep.mobileExerciseId
        ? EXERCISES.find((item) => item.id === previousStep.mobileExerciseId)?.name
        : null;
    const backLabel = previousExerciseName
      ? `Back to ${previousExerciseName}`
      : previousStep?.mobileView === "home"
        ? "Back to Train"
        : "Back to exercises";

    const sessionTotalSets = sessionExercises.reduce(
      (total, item) => total + (item.setsCount || 3),
      0,
    );
    const sessionLoggedSets = sessionExercises.reduce((total, item) => {
      const count = item.setsCount || 3;
      return (
        total +
        Array.from({ length: count }, (_, idx) => idx).filter(
          (idx) => Number(state.sets[`${item.id}-${idx}`]) > 0,
        ).length
      );
    }, 0);
    const lastTimeEntry = [...state.log]
      .sort((a, b) => b.d - a.d)
      .find((entry) => {
        const setsList = entry.exerciseSets?.[activeExercise.id];
        return Array.isArray(setsList) && setsList.length > 0;
      });
    const lastTimeSets = lastTimeEntry?.exerciseSets?.[activeExercise.id] || [];
    const lastTimeSetWeights = lastTimeEntry?.exerciseSetWeights?.[activeExercise.id] || [];
    const restActiveForThis = Boolean(
      state.restEndsAt || state.restPendingFor?.exerciseId === activeExercise.id,
    );

    return (
      <>
        {storageBanner}
        <ExercisePlayer
          exercise={activeExercise}
          exerciseNumber={currentIndex >= 0 ? currentIndex + 1 : 1}
          totalExercises={sessionExercises.length}
          sessionLoggedSets={sessionLoggedSets}
          sessionTotalSets={sessionTotalSets}
          lastTimeSets={lastTimeSets}
          lastTimeSetWeights={lastTimeSetWeights}
          weightUnit={state.profile?.weightUnit || "kg"}
          theme={resolvedTheme}
          timerBase={state.timerBase || 0}
          timerStartedAt={state.timerStartedAt || null}
          restEndsAt={state.restEndsAt || null}
          restTotalSeconds={state.restTotalSeconds || activeExercise.restSeconds || 90}
          restActiveForThis={restActiveForThis}
          setIndex={activeSetIndex}
          sets={state.sets}
          setWeights={state.setWeights}
          effortRating={state.effort?.[activeExercise.id] || null}
          nextExercise={nextExercise}
          backLabel={backLabel}
          navDirection={navDirection}
          undoToast={undoToast}
          onDismissUndoToast={() => {
            if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
            setUndoToast(null);
          }}
          onBack={() =>
            navigateBack(() => {
              setNavDirection("back");
              runSpatialTransition(
                () => dispatch({ type: "NAVIGATE_BACK", now: Date.now() }),
                "back",
              );
            })
          }
          onExitSession={() => setLeaveConfirmOpen(true)}
          onNextExercise={openMobileExercise}
          onFinishWorkout={finishSession}
          onToggleTimer={() => dispatch({ type: "TOGGLE_HOLD_TIMER", now: Date.now() })}
          onResetTimer={() => dispatch({ type: "RESET_HOLD_TIMER" })}
          onCompleteSet={completeMobileSet}
          onUndoLastSet={undoLastSet}
          onRateEffort={(exerciseId, rating) =>
            dispatch({ type: "RATE_EFFORT", exerciseId, rating })
          }
          onChangeLevel={changeExerciseLevel}
          onAdjustRest={(delta) =>
            dispatch({
              type: "ADJUST_REST",
              delta,
              fallbackRestSeconds: activeExercise.restSeconds || 90,
              now: Date.now(),
            })
          }
          onSkipRest={() => dispatch({ type: "SKIP_REST" })}
        />
        {leaveDialog}
        {staleDialog}
      </>
    );
  }

  const displaySession = state.start ? activeSession : nextOpenSession;
  const activeWorkoutTone = mobileBodyPart
    ? mobileBodyPart.name.toLowerCase()
    : getMuscleTone((activeExercise || planExercises[0])?.muscles?.[0] || "chest");
  const profileDialog = (
    <Suspense fallback={null}>
      <ProfileDialog
        open={mobileProfileOpen}
        profile={state.profile}
        currentState={state}
        theme={state.theme}
        cookieConsent={cookieConsent}
        storageError={storageError}
        onChangeTheme={(theme) => dispatch({ type: "SET_THEME", theme })}
        onChangeCookieConsent={handleCookieConsent}
        onExportData={exportBackup}
        onImportData={importBackup}
        onDeleteLogEntry={(targetEntry) => dispatch({ type: "DELETE_LOG_ENTRY", targetEntry })}
        onDeleteBodyWeight={(id) => dispatch({ type: "DELETE_BODY_WEIGHT", id })}
        onApplySyncedState={(nextState) => dispatch({ type: "IMPORT_STATE", nextState })}
        onClose={() => setMobileProfileOpen(false)}
        onEdit={() => {
          setMobileProfileOpen(false);
          setMobileProfileEditOpen(true);
        }}
        onLogout={logout}
      />
    </Suspense>
  );

  return (
    <>
      {storageBanner}
      <Suspense fallback={tab === "today" ? null : <ScreenLoadingFallback />}>
        <div key={tab} className="app-tab-panel" data-tab-dir={tabDirection}>
          {tab === "today" ? (
            <TrainDashboard
              state={state}
              log={state.log}
              target={sessionTarget}
              weekNumber={planWeek}
              activeSession={displaySession}
              planCount={planExercises.length}
              onOpenProfile={openProfile}
              onOpenSession={openMobileSession}
              onResumeWorkout={resumeMobileWorkout}
              onOpenBodyPart={openMobileBodyPart}
              onManagePlan={() => setTab("plan")}
              onPersonalize={() => {
                try {
                  window.sessionStorage.removeItem("htf-guest-explore");
                } catch {
                  // Ignore storage errors
                }
                setGuestExplore(false);
              }}
              onSetReadiness={(date, status) => dispatch({ type: "SET_READINESS", date, status })}
              onToggleDeload={(enabled) => dispatch({ type: "TOGGLE_DELOAD_MODE", enabled })}
            />
          ) : tab === "plan" ? (
            <Plan
              state={state}
              target={sessionTarget}
              currentWeekLogs={currentWeekLogs}
              activeSession={displaySession}
              hasActiveWorkout={hasActiveWorkout}
              activeWorkoutLabel={activeWorkoutLabel}
              onOpenProfile={openProfile}
              onStartSession={openMobileSession}
              onResumeWorkout={resumeMobileWorkout}
              onChangeSessionPlan={(sessionIndex, nextIds) =>
                dispatch({ type: "CHANGE_SESSION_PLAN", sessionIndex, nextIds })
              }
              onUpdateOverride={(exerciseId, patch) =>
                dispatch({ type: "UPDATE_PLAN_OVERRIDE", exerciseId, patch })
              }
              onChangeLevel={changeExerciseLevel}
              onUpgradeTrack={(nextTrack) => dispatch({ type: "UPGRADE_TRACK", nextTrack })}
              onCreateCustomExercise={(exercise) =>
                dispatch({ type: "ADD_CUSTOM_EXERCISE", exercise })
              }
              onUpdateSchedule={(scheduleDays, reminderTime) =>
                dispatch({ type: "UPDATE_SCHEDULE", scheduleDays, reminderTime })
              }
            />
          ) : (
            <ProgressView
              profile={state.profile}
              log={state.log}
              bodyWeightLog={state.bodyWeightLog}
              measurementsLog={state.measurementsLog}
              customExercises={state.customExercises}
              plannedWeekLogs={plannedWeekLogs}
              sessionTarget={sessionTarget}
              historyEntries={historyEntries}
              onOpenProfile={openProfile}
              onStartWorkout={() => setTab("today")}
              onSelectHistoryEntry={(entry, source) =>
                runSpatialTransition(() => setSelectedHistoryEntry(entry), "forward", { source })
              }
              onAddBodyWeight={(entry) => dispatch({ type: "ADD_BODY_WEIGHT", entry })}
              onDeleteBodyWeight={(id) => dispatch({ type: "DELETE_BODY_WEIGHT", id })}
              onAddMeasurement={(entry) => dispatch({ type: "ADD_MEASUREMENT", entry })}
              onDeleteMeasurement={(id) => dispatch({ type: "DELETE_MEASUREMENT", id })}
            />
          )}
        </div>
      </Suspense>
      <Nav
        tab={tab}
        setTab={setTab}
        hasActiveWorkout={hasActiveWorkout}
        activeTone={activeWorkoutTone}
      />
      {profileDialog}
      {tab !== "progress" && switchDialog}
      {staleDialog}
      {tab === "progress" && (
        <HistoryDetailDialog
          open={Boolean(selectedHistoryEntry)}
          entry={selectedHistoryEntry}
          onClose={() => setSelectedHistoryEntry(null)}
          onDelete={(targetEntry) => dispatch({ type: "DELETE_LOG_ENTRY", targetEntry })}
        />
      )}
      {!cookieConsent ? (
        <CookieConsentBanner onSelect={handleCookieConsent} />
      ) : backupReminderAckCount < state.log.length &&
        shouldShowBackupReminder(state.log.length) ? (
        <BackupReminderBanner
          workoutCount={state.log.length}
          onExport={exportBackup}
          onDismiss={() => {
            dismissBackupReminder(state.log.length);
            setBackupReminderAckCount(state.log.length);
          }}
        />
      ) : !iosInstallDismissed ? (
        <IosInstallBanner
          onDismiss={() => {
            dismissIosInstallPrompt();
            setIosInstallDismissed(true);
          }}
        />
      ) : null}
    </>
  );
}

export default function App() {
  const [bootDone, setBootDone] = useState(() => hasWarmBootCache());
  const [bootMeta] = useState(() => readBootMeta());

  return (
    <>
      <Suspense fallback={<ScreenLoadingFallback fullScreen />}>
        <AppContent />
      </Suspense>
      {!bootDone && (
        <AssetLoadingScreen
          hasProfile={bootMeta.hasProfile}
          initialTab={bootMeta.initialTab}
          onComplete={() => {
            if (getCookieConsent() === "accepted") {
              markWarmBootCache();
            }
            setBootDone(true);
          }}
        />
      )}
      <PwaUpdateToast />
    </>
  );
}
