import { lazy, Suspense, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ANATOMY_PALETTE, anatomyColor } from "../features/exercise/anatomyPalette";
import { MuscleInspector } from "../features/exercise/components/MuscleInspector";
import { fittedView, ModelZoom } from "../features/exercise/components/ModelZoom";
import anatomyRows from "../data/pushUpAnatomy.json";
import { View, Maximize, Minimize, RotateCcw, Volume2, VolumeX } from "lucide-react";
import NumberFlow from "@number-flow/react";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../components/ui/dropdown-menu";
import { ErrorBoundary } from "../components/ui/ErrorBoundary";
import { Icon, IconSwap } from "../components/ui/Icon";
import { ToggleGroup, ToggleGroupItem } from "../components/ui/toggle-group";
import { FullCueDialog } from "../components/workout/WorkoutDialogs";
import { useDialogBackHistory } from "../hooks/useAppHistory";
import { getExerciseMedia, usesAnatomyAtlas, demoLabels } from "../data/exerciseMedia";
import {
  formatElapsedTime,
  getMuscleTone,
  isTimedExercise,
  parseTargetReps,
} from "../features/dashboard/utils/dashboardUtils";
import { ExerciseIllustration } from "../features/exercise/components/ExerciseIllustration";
import {
  computeMuscleShares,
  playTimerTone,
  unlockTimerAudio,
} from "../features/workout/utils/workoutSession";
import { useLiveNow } from "../hooks/useLiveNow";
import { useRubberBand } from "../hooks/useRubberBand";
import { useSwipeDismiss } from "../hooks/useSwipeDismiss";
import { getLowPower2DMode, triggerHaptic } from "../lib/visualPreferences";
import type { EffortRating, ResolvedExercise, UndoSetSnapshot, WeightUnit } from "../types";

const ExerciseScene = lazy(() => import("../features/exercise/three/ExerciseScene"));

function WorkoutFullscreenButton() {
  const root = document.documentElement;
  const [active, setActive] = useState(document.fullscreenElement === root);
  const [failed, setFailed] = useState(false);
  const requested = useRef(false);

  useEffect(() => {
    const sync = () => {
      const fullscreen = document.fullscreenElement === root;
      if (!fullscreen) requested.current = false;
      setActive(fullscreen);
    };
    document.addEventListener("fullscreenchange", sync);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      if (requested.current && document.fullscreenElement === root) {
        void document.exitFullscreen().catch(() => {});
      }
      requested.current = false;
    };
  }, [root]);

  useEffect(() => {
    if (!failed) return;
    const timeout = window.setTimeout(() => setFailed(false), 2500);
    return () => window.clearTimeout(timeout);
  }, [failed]);

  if (!document.fullscreenEnabled || !root.requestFullscreen || !document.exitFullscreen)
    return null;

  async function toggle() {
    setFailed(false);
    try {
      if (document.fullscreenElement === root) {
        await document.exitFullscreen();
      } else if (!requested.current) {
        // Include the portalled workout menus and dialogs in the fullscreen layer.
        requested.current = true;
        await root.requestFullscreen({ navigationUI: "hide" });
        if (!requested.current && document.fullscreenElement === root) {
          await document.exitFullscreen();
        }
      }
    } catch {
      requested.current = document.fullscreenElement === root;
      setFailed(true);
    }
  }

  const Icon = active ? Minimize : Maximize;
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="workout-fullscreen rounded-xl text-muted-foreground"
        aria-label={active ? "Exit fullscreen" : "Enter fullscreen"}
        onClick={toggle}
      >
        <Icon aria-hidden="true" />
      </Button>
      {failed && (
        <span
          role="status"
          className="absolute top-full right-0 z-10 rounded-xl bg-card px-3 py-2 text-sm shadow-md"
        >
          Fullscreen unavailable
        </span>
      )}
    </>
  );
}

function CircularTimer({
  remaining,
  total,
  label,
  meta,
  size = 216,
  clockLarge = false,
  actions,
}: {
  remaining: number;
  total: number;
  label: string;
  meta?: React.ReactNode;
  size?: number;
  clockLarge?: boolean;
  actions?: React.ReactNode;
}) {
  const safeTotal = Math.max(1, total || 1);
  const clampedRemaining = Math.max(0, Math.min(safeTotal, remaining));
  const strokeWidth = 10;
  const radius = (size - strokeWidth) / 2 - 4;
  const circumference = 2 * Math.PI * radius;
  const progress = clampedRemaining / safeTotal;
  const dashOffset = circumference * (1 - progress);

  return (
    <div className={`circular-timer ${clockLarge ? "large" : ""}`}>
      <div className="circular-timer-ring" style={{ width: size, height: size }}>
        <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden="true">
          <circle
            className="circular-timer-track"
            cx={size / 2}
            cy={size / 2}
            r={radius}
            strokeWidth={strokeWidth}
            fill="none"
          />
          <circle
            className="circular-timer-progress"
            cx={size / 2}
            cy={size / 2}
            r={radius}
            strokeWidth={strokeWidth}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        </svg>
        <div className="circular-timer-readout">
          <strong>{formatElapsedTime(remaining)}</strong>
          <span>{label}</span>
        </div>
      </div>
      {meta && <div className="circular-timer-meta">{meta}</div>}
      {actions && <div className="circular-timer-actions">{actions}</div>}
    </div>
  );
}

function UndoThumbToast({
  toast,
  onUndo,
  onDismiss,
}: {
  toast: UndoSetSnapshot;
  onUndo: () => void;
  onDismiss: () => void;
}) {
  const { ref, swipeState, swipeProps } = useSwipeDismiss({
    edge: "bottom",
    onDismiss,
  });

  return (
    <div
      ref={ref}
      className={`swipe-dismissible flex items-center justify-between gap-2 rounded-xl border border-border bg-card/95 px-3 py-1.5 text-xs text-muted-foreground shadow-sm ${swipeState ? `swipe-${swipeState}` : ""}`}
      role="status"
      aria-live="polite"
      {...swipeProps}
    >
      <span className="min-w-0 truncate font-medium text-foreground">{toast.label}</span>
      <Button
        type="button"
        size="sm"
        variant="secondary"
        className="h-11 shrink-0 gap-1 rounded-lg px-2.5 text-xs font-medium"
        onClick={onUndo}
      >
        <RotateCcw className="size-3" aria-hidden="true" />
        <span>Undo</span>
      </Button>
    </div>
  );
}

export function ExercisePlayer({
  exercise,
  exerciseNumber,
  totalExercises,
  sessionLoggedSets,
  sessionTotalSets,
  lastTimeSets,
  lastTimeSetWeights = [],
  weightUnit = "kg",
  theme,
  timerBase,
  timerStartedAt,
  restEndsAt,
  restTotalSeconds,
  restActiveForThis,
  setIndex,
  sets,
  setWeights = {},
  effortRating,
  nextExercise,
  backLabel,
  navDirection,
  undoToast,
  onBack,
  onExitSession,
  onNextExercise,
  onFinishWorkout,
  onToggleTimer,
  onResetTimer,
  onCompleteSet,
  onUndoLastSet,
  onDismissUndoToast,
  onRateEffort,
  onChangeLevel,
  onAdjustRest,
  onSkipRest,
}: {
  exercise: ResolvedExercise;
  exerciseNumber: number;
  totalExercises: number;
  sessionLoggedSets: number;
  sessionTotalSets: number;
  lastTimeSets: number[];
  lastTimeSetWeights?: number[];
  weightUnit?: WeightUnit;
  theme: "light" | "dark";
  timerBase: number;
  timerStartedAt: number | null;
  restEndsAt: number | null;
  restTotalSeconds: number;
  restActiveForThis: boolean;
  setIndex: number;
  sets: Record<string, number>;
  setWeights?: Record<string, number>;
  effortRating: EffortRating | null;
  nextExercise: ResolvedExercise | null;
  backLabel: string;
  navDirection: "forward" | "back";
  undoToast: UndoSetSnapshot | null;
  onBack: (source?: HTMLElement) => void;
  onExitSession: () => void;
  onNextExercise: (exerciseId: string) => void;
  onFinishWorkout: () => void;
  onToggleTimer: () => void;
  onResetTimer: () => void;
  onCompleteSet: (repsValue: number, weightValue?: number) => void;
  onUndoLastSet: () => void;
  onDismissUndoToast: () => void;
  onRateEffort: (exerciseId: string, rating: EffortRating) => void;
  onChangeLevel?: (exerciseId: string, nextLevel: number) => void;
  onAdjustRest: (delta: number) => void;
  onSkipRest: () => void;
}) {
  const playerRef = useRubberBand<HTMLElement>({ maxPull: 24, ignoreSelector: ".stage" });
  const modelStageRef = useRef<HTMLDivElement>(null);
  const modelViewRef = useRef(fittedView);
  const running = Boolean(timerStartedAt);
  const nowMs = useLiveNow(Boolean(timerStartedAt || restEndsAt), 500);
  const elapsed =
    (timerBase || 0) +
    (timerStartedAt ? Math.max(0, Math.floor((nowMs - timerStartedAt) / 1000)) : 0);
  // Ensure restSeconds is never negative
  const restSeconds = Math.max(0, restEndsAt ? Math.ceil((restEndsAt - nowMs) / 1000) : 0);

  const totalSets = exercise.setsCount || 3;
  const restDuration = Math.max(15, restTotalSeconds || exercise.restSeconds || 90);
  const setSlots = Array.from({ length: totalSets }, (_, index) => index);
  const completedSets = setSlots.map((index) => sets[`${exercise.id}-${index}`]).filter(Boolean);
  const isComplete = completedSets.length >= totalSets;
  const timed = isTimedExercise(exercise);
  const supportsLoad = exercise.equipment === "weights" || exercise.equipment === "machine";
  const weightStep = weightUnit === "lbs" ? 5 : 2.5;
  const defaultReps = parseTargetReps(exercise.target);
  const getInitialWeight = () => {
    const prevSetWeight = setIndex > 0 ? setWeights[`${exercise.id}-${setIndex - 1}`] : undefined;
    if (prevSetWeight && prevSetWeight > 0) return prevSetWeight;
    const lastSetWeight = lastTimeSetWeights[setIndex] ?? lastTimeSetWeights[0];
    return lastSetWeight && lastSetWeight > 0 ? lastSetWeight : 0;
  };
  const [setReps, setSetReps] = useState(defaultReps);
  const [setWeight, setSetWeight] = useState<number>(getInitialWeight);
  const [menuOpen, setMenuOpen] = useState(false);
  const [demoSpeed, setDemoSpeed] = useState(1);
  const [replay, setReplay] = useState(0);
  const [angle, setAngle] = useState(0);
  const stageTouch = useRef({ x: 0, y: 0 });
  const [demoPlaying, setDemoPlaying] = useState(true);
  const [prefer2D, setPrefer2D] = useState(() => {
    if (getLowPower2DMode()) return true;
    const nav = navigator as Navigator & {
      deviceMemory?: number;
      connection?: { saveData?: boolean };
    };
    return Boolean(nav.connection?.saveData || (nav.deviceMemory && nav.deviceMemory <= 2));
  });
  const [model3DReady, setModel3DReady] = useState(false);
  const [model3DError, setModel3DError] = useState(false);
  const [model3DRetryKey, setModel3DRetryKey] = useState(0);
  const [model3DStageText, setModel3DStageText] = useState("Loading 3D model…");
  const [selectedMuscleState, setSelectedMuscleState] = useState<{
    exerciseId: string | null;
    muscle: string | null;
  }>({
    exerciseId: null,
    muscle: null,
  });
  const [fullCueOpen, setFullCueOpen] = useState(false);
  useDialogBackHistory(fullCueOpen, () => setFullCueOpen(false));
  const [restAnnouncement, setRestAnnouncement] = useState("");
  const [soundEnabled, setSoundEnabled] = useState(() => {
    try {
      return window.localStorage.getItem("htf-timer-sound") !== "0";
    } catch {
      return true;
    }
  });
  const toggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("htf-timer-sound", next ? "1" : "0");
      } catch {
        // Ignore storage errors.
      }
      if (next) unlockTimerAudio();
      return next;
    });
  };
  const toggleTimerRef = useRef(onToggleTimer);
  useEffect(() => {
    toggleTimerRef.current = onToggleTimer;
  }, [onToggleTimer]);
  const lastCueSecondRef = useRef<number | null>(null);
  const prevRestModeRef = useRef(false);
  const stepAmount = timed ? 5 : 1;
  const holdRemaining = timed ? Math.max(0, setReps - elapsed) : 0;

  useEffect(() => {
    setSetReps(defaultReps);
    const prevSetWeight = setIndex > 0 ? setWeights[`${exercise.id}-${setIndex - 1}`] : undefined;
    const fallbackWeight =
      prevSetWeight && prevSetWeight > 0
        ? prevSetWeight
        : (lastTimeSetWeights[setIndex] ?? lastTimeSetWeights[0] ?? 0);
    setSetWeight(fallbackWeight > 0 ? fallbackWeight : 0);
  }, [exercise.id, setIndex, defaultReps, setWeights, lastTimeSetWeights]);

  const media = getExerciseMedia(exercise.id);
  const has3DModel = Boolean(media.modelUrl);

  useEffect(() => {
    setDemoPlaying(true);
    setAngle(0);
    setInspection([]);
    setInspectorOpen(false);
    modelViewRef.current = fittedView;
    lastCueSecondRef.current = null;
    setModel3DReady(false);
    setModel3DError(false);
    setModel3DStageText("Loading 3D model…");
  }, [exercise.id]);

  useEffect(() => {
    if (!has3DModel || prefer2D || model3DReady || model3DError) return undefined;
    const t1 = window.setTimeout(() => setModel3DStageText("Decoding model geometry…"), 450);
    const t2 = window.setTimeout(
      () => setModel3DStageText("Preparing muscle visualization…"),
      1100,
    );
    const t3 = window.setTimeout(() => setModel3DStageText("Initializing training scene…"), 1800);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [exercise.id, model3DRetryKey, has3DModel, prefer2D, model3DReady, model3DError]);

  useEffect(() => {
    let sentinel: WakeLockSentinel | null = null;
    let active = true;
    const acquireWakeLock = async () => {
      try {
        if (!active || !navigator.wakeLock || document.visibilityState !== "visible") return;
        sentinel = await navigator.wakeLock.request("screen");
      } catch {
        // Wake Lock unsupported or denied.
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === "visible") acquireWakeLock();
    };
    acquireWakeLock();
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", handleVisibility);
      // Add a safety check to prevent calling release on potentially disposed wake lock
      if (sentinel) {
        sentinel.release().catch(() => {});
      }
    };
  }, []);

  useEffect(() => {
    if (timed && !isComplete && !restActiveForThis && running && holdRemaining === 0) {
      toggleTimerRef.current?.();
    }
  }, [timed, isComplete, restActiveForThis, running, holdRemaining]);

  const isRestPhase = restActiveForThis && (!isComplete || Boolean(nextExercise));
  const mode = isRestPhase ? "rest" : isComplete ? "complete" : "active";
  const restFinished = isRestPhase && restSeconds === 0;

  useEffect(() => {
    if (mode !== "rest") {
      lastCueSecondRef.current = null;
      prevRestModeRef.current = false;
      setRestAnnouncement("");
      return;
    }
    if (!prevRestModeRef.current) {
      prevRestModeRef.current = true;
      setRestAnnouncement(`Rest timer started, ${formatElapsedTime(restDuration)}`);
    }
    if (lastCueSecondRef.current === restSeconds) return;
    lastCueSecondRef.current = restSeconds;
    if (restSeconds === 10) {
      setRestAnnouncement("10 seconds of rest remaining");
    } else if (restSeconds === 3 || restSeconds === 2 || restSeconds === 1) {
      if (restSeconds === 3) setRestAnnouncement("3 seconds");
      navigator.vibrate?.(35);
      triggerHaptic(35);
      if (soundEnabled) playTimerTone(660, 0.08);
    } else if (restSeconds === 0) {
      setRestAnnouncement("Rest complete. Ready for next set.");
      navigator.vibrate?.([140, 60, 140]);
      triggerHaptic([140, 60, 140]);
      if (soundEnabled) playTimerTone(880, 0.18);
      if (
        document.visibilityState === "hidden" &&
        typeof Notification !== "undefined" &&
        Notification.permission === "granted"
      ) {
        try {
          new Notification("HTF Rest Complete", {
            body: `Ready for your next set of ${exercise.name}.`,
            icon: "/icon-192.png",
          });
        } catch {
          // Ignore notification errors
        }
      }
    }
  }, [mode, restSeconds, restDuration, soundEnabled, exercise.name]);

  const hasDemo = mode === "active" && (!timed || has3DModel);
  const isModelPlaying = hasDemo && demoPlaying;
  const show3DStage = has3DModel && !prefer2D;
  const [inspection, setInspection] = useState<number[]>([]);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const mapped = usesAnatomyAtlas(media.modelUrl);
  const sideFirst = [
    "plank",
    "push-ups",
    "bench-press",
    "leg-raises",
    "crunches",
    "table-rows",
    "leg-extensions",
  ].includes(exercise.id);
  // Every exercise cycles smoothly through Side, Front, 3/4, and Rear (no duplicate angles).
  const views = sideFirst
    ? (["right", "straight", "front", "rear"] as const)
    : (["front", "straight", "right", "rear"] as const);
  const viewNames = sideFirst ? ["Side", "Front", "3/4", "Rear"] : ["3/4", "Front", "Side", "Rear"];
  const demoReady = show3DStage && model3DReady && !model3DError;
  const legendStyle = mapped
    ? ({
        "--mix-chest": ANATOMY_PALETTE.chest,
        "--mix-arms": exercise.muscles.includes("Biceps")
          ? ANATOMY_PALETTE.biceps
          : ANATOMY_PALETTE.triceps,
        "--mix-arms-2": ANATOMY_PALETTE.forearms,
        "--mix-back": ANATOMY_PALETTE.back,
        "--mix-shoulders": ANATOMY_PALETTE.shoulders,
        "--mix-core": ANATOMY_PALETTE.core,
        "--mix-legs":
          exercise.id === "calf-raises"
            ? ANATOMY_PALETTE.calves
            : exercise.id === "deadlifts"
              ? ANATOMY_PALETTE.hamstrings
              : ANATOMY_PALETTE.quads,
        "--mix-legs-2": ANATOMY_PALETTE.glutes,
        "--mix-legs-3": ANATOMY_PALETTE.hamstrings,
      } as CSSProperties)
    : undefined;
  const variationIsTitle = exercise.variation?.toLowerCase().endsWith(exercise.name.toLowerCase());
  const mappedPlayer = mapped && hasDemo;
  const showInspector = mappedPlayer && show3DStage && inspectorOpen;
  useDialogBackHistory(showInspector, () => setInspectorOpen(false));
  const anatomy = useMemo(
    () =>
      mapped
        ? {
            ids: inspection,
            selectedLabel:
              selectedMuscleState.exerciseId === exercise.id ? selectedMuscleState.muscle : null,
            primary: exercise.primary.flatMap(({ name }) =>
              name === "Quadriceps"
                ? ["Rectus femoris", "Vastus lateralis", "Vastus medialis"]
                : [name],
            ),
            secondary: exercise.secondary.flatMap(({ name }) =>
              name === "Hamstrings"
                ? ["Biceps femoris", "Semitendinosus", "Semimembranosus"]
                : [name],
            ),
            stabilizers: exercise.stabilizers.map((item) => item.name),
          }
        : undefined,
    [
      mapped,
      inspection,
      selectedMuscleState,
      exercise.id,
      exercise.primary,
      exercise.secondary,
      exercise.stabilizers,
    ],
  );
  const inspecting = Boolean(anatomy?.ids.length);
  const inspected = inspection.map((id) => anatomyRows[id - 1]);
  const inspectedColors = [...new Set(inspected.map((row) => anatomyColor(row.parent)))];
  const selectedMuscle =
    selectedMuscleState.exerciseId === exercise.id ? selectedMuscleState.muscle : null;
  const toggleSelectedMuscle = (muscleName: string) => {
    setInspection([]);
    setSelectedMuscleState((prev) => ({
      exerciseId: exercise.id,
      muscle: prev.exerciseId === exercise.id && prev.muscle === muscleName ? null : muscleName,
    }));
  };
  const lastLoggedSetReps = completedSets[completedSets.length - 1];
  const muscleShares = computeMuscleShares(exercise);
  const selectedMuscleShare = selectedMuscle
    ? muscleShares.find((item) => item.muscle === selectedMuscle) || null
    : null;

  const workingMusclesPanel = (
    <Card
      className="mobile-player-muscles rounded-2xl border bg-card p-3.5 gap-2"
      data-mapped={mapped || undefined}
    >
      <div className="mobile-muscle-live-head">
        <div>
          <strong>Working muscles</strong>
        </div>
        <button
          type="button"
          className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg px-1 text-xs font-medium text-muted-foreground hover:text-foreground"
          aria-label={`Open form guide for ${exercise.name}`}
          onClick={() => setFullCueOpen(true)}
        >
          <Icon name="info" size={14} />
          Guide
        </button>
      </div>
      {muscleShares.length > 0 && (
        <>
          <div
            className="mobile-muscle-focus-bar"
            role="img"
            aria-label={`Muscle focus: ${muscleShares.map((item) => `${item.muscle} ${item.pct}%`).join(", ")}`}
          >
            {muscleShares.map((item) => (
              <i
                key={item.muscle}
                data-tone={item.tone}
                data-tone-variant={item.toneVariant > 0 ? String(item.toneVariant) : undefined}
                style={{ width: `${item.pct}%` }}
                aria-hidden="true"
              />
            ))}
          </div>
          <div className="mobile-muscle-tags">
            {muscleShares.map((item) => {
              const isSelected = show3DStage && selectedMuscle === item.muscle;
              const toneVariant = item.toneVariant > 0 ? String(item.toneVariant) : undefined;
              if (!show3DStage) {
                return (
                  <span key={item.muscle} className="mobile-muscle-tag">
                    <i aria-hidden="true" data-tone={item.tone} data-tone-variant={toneVariant} />
                    <span>{item.muscle}</span>
                    <b>{item.pct}%</b>
                  </span>
                );
              }
              return (
                <button
                  type="button"
                  key={item.muscle}
                  aria-pressed={isSelected}
                  className={`mobile-muscle-tag interactive ${isSelected ? "on" : ""}`}
                  onClick={() => toggleSelectedMuscle(item.muscle)}
                >
                  <i aria-hidden="true" data-tone={item.tone} data-tone-variant={toneVariant} />
                  <span>{item.muscle}</span>
                  <b>{item.pct}%</b>
                </button>
              );
            })}
          </div>
          {mapped && (
            <button
              type="button"
              className="mobile-muscle-helper"
              aria-haspopup={show3DStage ? "dialog" : undefined}
              aria-expanded={show3DStage ? showInspector : undefined}
              aria-label={show3DStage ? "Inspect individual muscles" : undefined}
              onClick={() => (show3DStage ? setInspectorOpen(true) : setPrefer2D(false))}
            >
              {show3DStage ? "Inspect muscles" : "Show muscle highlights in 3D"}
              <Icon name={show3DStage ? "up" : "right"} size={14} />
            </button>
          )}
        </>
      )}
    </Card>
  );

  const headerSubtitle =
    mode === "rest"
      ? isComplete
        ? "Rest complete"
        : `Rest after Set ${completedSets.length}/${totalSets}`
      : isComplete
        ? `${totalSets}/${totalSets} complete`
        : `Set ${setIndex + 1}/${totalSets}`;
  const sessionProgressPct =
    sessionTotalSets > 0 ? Math.min(100, (sessionLoggedSets / sessionTotalSets) * 100) : 0;

  return (
    <main
      ref={playerRef}
      className="mobile-player-shell rubber-section"
      data-mapped={mappedPlayer || undefined}
      data-demo={hasDemo || undefined}
      style={legendStyle}
    >
      <header className="mobile-player-topbar">
        <Button
          type="button"
          size="icon"
          variant="outline"
          className="h-11 w-11 rounded-xl"
          aria-label={backLabel || "Back"}
          onClick={(event) => onBack(event.currentTarget)}
        >
          <Icon name="left" size={18} />
        </Button>
        <div className="mobile-player-title-wrap">
          <h1>{variationIsTitle ? exercise.variation : exercise.name}</h1>
          <span>
            {!variationIsTitle && exercise.variation && mode === "active" && (
              <span className="truncate">{exercise.variation} · </span>
            )}
            {headerSubtitle}
          </span>
        </div>
        <WorkoutFullscreenButton />
        <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                size="icon"
                variant="outline"
                className="h-11 w-11 rounded-xl"
                aria-label="Workout options"
              />
            }
          >
            <IconSwap active={menuOpen} on="close" off="more" size={18} />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => setFullCueOpen(true)}>
              <Icon name="info" size={15} />
              <span>Form guide</span>
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onClick={onExitSession}>
              <Icon name="close" size={15} />
              <span>Cancel workout</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      <div className="mobile-session-progress-row">
        <div
          className="mobile-session-progress-track"
          role="progressbar"
          aria-label="Session progress"
          aria-valuemin={0}
          aria-valuemax={Math.max(1, sessionTotalSets)}
          aria-valuenow={sessionLoggedSets}
        >
          <span style={{ width: `${sessionProgressPct}%` }} />
        </div>
        <small>
          {sessionLoggedSets} of {sessionTotalSets} sets
        </small>
      </div>

      <ToggleGroup
        type="single"
        value={String(setIndex)}
        className="w-full"
        aria-label="Exercise sets"
      >
        {setSlots.map((index) => {
          const logged = sets[`${exercise.id}-${index}`];
          const loggedWeight = setWeights[`${exercise.id}-${index}`];
          return (
            <ToggleGroupItem
              key={index}
              value={String(index)}
              className="pointer-events-none h-11 flex-1 gap-1.5 rounded-lg text-xs font-medium"
            >
              {logged ? (
                <span className="tabular-nums font-semibold">
                  {loggedWeight && loggedWeight > 0
                    ? `${logged} × ${loggedWeight}${weightUnit}`
                    : `${logged} ${timed ? "sec" : "reps"}`}
                </span>
              ) : (
                `Set ${index + 1}`
              )}
            </ToggleGroupItem>
          );
        })}
      </ToggleGroup>

      <div
        className={`mobile-player-workspace ios-step-${navDirection || "forward"}`}
        key={exercise.id}
      >
        <div className="mobile-player-stage-slot">
          {mode === "rest" ? (
            <section
              className={`mobile-rest-open ${restFinished ? "is-rest-done" : restSeconds <= 3 && restSeconds > 0 ? "is-rest-countdown" : ""}`}
              aria-label="Rest timer"
            >
              <span className="sr-only" aria-live="polite">
                {restAnnouncement}
              </span>
              <CircularTimer
                remaining={restSeconds}
                total={restDuration}
                size={212}
                clockLarge
                label={restFinished ? "READY" : "REST"}
                actions={
                  <div className="flex items-center justify-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-11 px-3 rounded-xl text-xs font-medium"
                      onClick={() => onAdjustRest(-15)}
                    >
                      −15s
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-11 px-3 rounded-xl text-xs font-medium"
                      onClick={() => onAdjustRest(15)}
                    >
                      +15s
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      className="h-11 w-11 rounded-xl"
                      aria-label={
                        soundEnabled ? "Mute rest timer sound" : "Enable rest timer sound"
                      }
                      aria-pressed={soundEnabled}
                      onClick={toggleSound}
                    >
                      {soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
                    </Button>
                  </div>
                }
              />
              {restFinished && (
                <p className="mobile-rest-ready-cue" role="status">
                  Rest complete — ready for next set
                </p>
              )}
              <div className="mobile-rest-next-meta">
                <strong>
                  {isComplete && nextExercise
                    ? `Next: ${nextExercise.name} · ${isTimedExercise(nextExercise) ? nextExercise.target : `${nextExercise.target} reps`}`
                    : `Next: Set ${setIndex + 1} · ${exercise.target} ${timed ? "" : "reps"}`.trim()}
                </strong>
                {lastLoggedSetReps ? (
                  <span>
                    Last set: {lastLoggedSetReps} {timed ? "sec" : "reps"}
                  </span>
                ) : null}
              </div>
            </section>
          ) : mode === "complete" ? (
            <section className="mobile-complete-open" aria-label={`${exercise.name} complete`}>
              <div className="mobile-center-badge" aria-hidden="true">
                <Icon name="check" size={20} weight="Bold" />
              </div>
              <span className="mobile-center-eyebrow">
                Exercise {exerciseNumber} of {totalExercises} complete
              </span>
              <h2>{nextExercise ? "All sets logged" : "Session complete"}</h2>
              <div
                className="mobile-effort-block"
                role="group"
                aria-label="How hard did this feel?"
              >
                <span>
                  Effort rating <small>(optional)</small>
                </span>
                <ToggleGroup
                  type="single"
                  value={effortRating ?? ""}
                  onValueChange={(value) => {
                    if (value) onRateEffort(exercise.id, value as EffortRating);
                  }}
                  className="w-full"
                >
                  {(["Easy", "Good", "Hard"] as EffortRating[]).map((rating) => (
                    <ToggleGroupItem
                      key={rating}
                      value={rating}
                      className="h-11 flex-1 rounded-lg text-xs font-medium"
                    >
                      {rating}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </div>
              {nextExercise ? (
                <div className="mobile-upnext-card">
                  <span className="mobile-upnext-label">Up next</span>
                  <div className="mobile-upnext-row">
                    <strong>{nextExercise.name}</strong>
                    <small>
                      {isTimedExercise(nextExercise)
                        ? nextExercise.target
                        : `${nextExercise.target} reps`}
                    </small>
                  </div>
                </div>
              ) : (
                <p className="mobile-rest-ready">All exercises for this session are logged.</p>
              )}
            </section>
          ) : timed && !has3DModel ? (
            <section className="mobile-timed-open" aria-label={`${exercise.name} hold timer`}>
              <CircularTimer
                remaining={holdRemaining}
                total={Math.max(1, setReps)}
                size={204}
                clockLarge
                label={holdRemaining === 0 ? "DONE" : running ? "HOLDING" : "HOLD"}
                actions={
                  <div className="flex items-center justify-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-11 px-3 rounded-xl text-xs font-medium"
                      onClick={onToggleTimer}
                    >
                      {running ? "Pause" : "Start"}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-11 px-3 rounded-xl text-xs font-medium"
                      onClick={onResetTimer}
                    >
                      Reset
                    </Button>
                  </div>
                }
              />
              {workingMusclesPanel}
            </section>
          ) : (
            <div className="mobile-active-stage-col" data-mapped={mapped || undefined}>
              <div
                className="mobile-player-stage"
                onPointerDown={(e) => {
                  stageTouch.current = { x: e.clientX, y: e.clientY };
                }}
                onClick={(e) => {
                  if (
                    Math.hypot(e.clientX - stageTouch.current.x, e.clientY - stageTouch.current.y) <
                    6
                  )
                    setDemoPlaying((value) => !value);
                }}
              >
                {has3DModel ? (
                  <>
                    <div
                      className={`mobile-stage-layer ${show3DStage && model3DReady && !model3DError ? "is-active" : "is-inactive"}`}
                      aria-hidden={!show3DStage || !model3DReady || model3DError}
                    >
                      <ErrorBoundary
                        resetKey={`${exercise.id}-${model3DRetryKey}`}
                        fallback={
                          <ExerciseIllustration
                            exercise={exercise}
                            playing={isModelPlaying && show3DStage}
                            media={media}
                          />
                        }
                      >
                        <div className="stage" ref={modelStageRef}>
                          <Suspense fallback={null}>
                            {show3DStage && !model3DError && (
                              <ExerciseScene
                                key={`${exercise.id}-${model3DRetryKey}`}
                                exercise={exercise.name}
                                modelUrl={media.modelUrl}
                                groundContact={Boolean(media.groundContact)}
                                muscles={exercise.muscles}
                                anatomy={anatomy}
                                viewRef={mapped ? modelViewRef : undefined}
                                theme={theme}
                                playing={isModelPlaying && show3DStage}
                                autoRotate={false}
                                slow={false}
                                speed={demoSpeed}
                                restartKey={replay}
                                loop
                                musclesVisible
                                selectedMuscle={selectedMuscle}
                                isolationMode={Boolean(selectedMuscle) || inspecting}
                                cameraView={views[angle]}
                                onReady={() => setModel3DReady(true)}
                                onContextLost={() => setModel3DError(true)}
                              />
                            )}
                          </Suspense>
                        </div>
                      </ErrorBoundary>
                    </div>
                    <div
                      className={`mobile-stage-layer ${!show3DStage || !model3DReady || model3DError ? "is-active" : "is-inactive"}`}
                      aria-hidden={show3DStage && model3DReady && !model3DError}
                    >
                      <ExerciseIllustration
                        exercise={exercise}
                        playing={isModelPlaying && (!show3DStage || !model3DReady || model3DError)}
                        media={media}
                        hideBadge={show3DStage}
                      />
                    </div>
                    {show3DStage && !model3DReady && !model3DError && (
                      <div
                        className="pointer-events-none absolute left-3 top-3 z-10 inline-flex items-center gap-2 rounded-full border border-border bg-background/85 px-3 py-1.5 text-[11px] font-medium text-muted-foreground backdrop-blur-sm"
                        role="status"
                        aria-live="polite"
                      >
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-foreground" />
                        <span>{model3DStageText}</span>
                      </div>
                    )}
                    {show3DStage && model3DError && (
                      <div className="absolute left-3 top-3 z-10 flex items-center gap-2 rounded-full border border-border bg-background/90 px-3 py-1 text-[11px] text-muted-foreground">
                        <span>3D unavailable · 2D active</span>
                        <button
                          type="button"
                          className="font-semibold text-foreground underline underline-offset-2"
                          onClick={(event) => {
                            event.stopPropagation();
                            setModel3DError(false);
                            setModel3DReady(false);
                            setModel3DStageText("Loading 3D model…");
                            setModel3DRetryKey((k) => k + 1);
                          }}
                        >
                          Retry
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="mobile-stage-layer is-active">
                    <ExerciseIllustration
                      exercise={exercise}
                      playing={isModelPlaying}
                      media={media}
                    />
                  </div>
                )}
                {show3DStage && model3DReady && !model3DError && inspecting && (
                  <button
                    type="button"
                    className="mobile-stage-muscle-pill"
                    aria-label="Clear individual muscle selection"
                    onClick={(event) => {
                      event.stopPropagation();
                      setInspection([]);
                    }}
                  >
                    {inspectedColors.slice(0, 3).map((color) => (
                      <i key={color} aria-hidden="true" style={{ backgroundColor: color }} />
                    ))}
                    <span>
                      {inspected.length === 1
                        ? `${inspected[0].side === "left" ? "L" : "R"} · ${inspected[0].anatomicalName}`
                        : `${inspected.length} selected`}
                    </span>
                    <Icon name="close" size={14} />
                  </button>
                )}
                {show3DStage && model3DReady && !model3DError && selectedMuscle && (
                  <button
                    type="button"
                    className="mobile-stage-muscle-pill"
                    aria-label={`Showing ${selectedMuscle}. Tap to show all muscles.`}
                    onClick={(event) => {
                      event.stopPropagation();
                      toggleSelectedMuscle(selectedMuscle);
                    }}
                  >
                    <i
                      aria-hidden="true"
                      data-tone={selectedMuscleShare?.tone || getMuscleTone(selectedMuscle)}
                      data-tone-variant={
                        selectedMuscleShare && selectedMuscleShare.toneVariant > 0
                          ? String(selectedMuscleShare.toneVariant)
                          : undefined
                      }
                    />
                    <span>{selectedMuscle}</span>
                    {selectedMuscleShare ? <b>{selectedMuscleShare.pct}%</b> : null}
                    <Icon name="close" size={14} />
                  </button>
                )}
                {has3DModel && (
                  <ToggleGroup
                    type="single"
                    value={show3DStage ? "3d" : "2d"}
                    onValueChange={(value) => {
                      if (value) {
                        if (value === "2d") {
                          setModel3DReady(false);
                          modelViewRef.current = fittedView;
                        }
                        setPrefer2D(value === "2d");
                      }
                    }}
                    aria-label="View mode"
                    className="mobile-stage-mode-pill h-7 w-auto gap-0 rounded-full border border-white/10 bg-black/40 p-0.5 backdrop-blur-md"
                    onClick={(event) => event.stopPropagation()}
                  >
                    {["3d", "2d"].map((value) => (
                      <ToggleGroupItem
                        key={value}
                        value={value}
                        className="h-full w-10 rounded-full px-0 text-xs font-medium text-zinc-400 hover:bg-white/10 hover:text-white data-pressed:bg-white data-pressed:text-black"
                      >
                        {value.toUpperCase()}
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                )}
                {demoReady && !inspecting && !selectedMuscle && (
                  <span className="pointer-events-none absolute top-3 left-3 z-2 max-w-[calc(100%-120px)] text-xs leading-7 font-medium text-muted-foreground">
                    {demoLabels[exercise.id]}
                  </span>
                )}
                {demoReady && (
                  <div
                    className="mobile-stage-zoom absolute bottom-3 right-14 z-2 flex h-8 items-center rounded-full border border-white/10 bg-black/40 text-white backdrop-blur-md"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      aria-label="Replay animation"
                      onClick={() => {
                        setReplay((v) => v + 1);
                        setDemoPlaying(true);
                      }}
                    >
                      <RotateCcw size={14} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Animation speed ${demoSpeed}x`}
                      className="text-xs font-medium tabular-nums"
                      onClick={() =>
                        setDemoSpeed((v) =>
                          v === 1 ? 0.5 : v === 0.5 ? 0.75 : v === 0.75 ? 1.5 : 1,
                        )
                      }
                    >
                      {demoSpeed}&times;
                    </button>
                    <button
                      type="button"
                      aria-label={`Camera view ${viewNames[angle]}`}
                      title="Change camera view"
                      onClick={() => {
                        setInspection([]);
                        setSelectedMuscleState({ exerciseId: exercise.id, muscle: null });
                        setAngle((v) => (v + 1) % views.length);
                      }}
                    >
                      <View size={15} />
                    </button>
                  </div>
                )}
                {mapped && show3DStage && model3DReady && !model3DError && (
                  <ModelZoom stageRef={modelStageRef} viewRef={modelViewRef} />
                )}
                <Button
                  type="button"
                  size="icon"
                  className="mobile-stage-demo-pill h-8 w-8 rounded-full border-white/10 bg-black/40 text-white backdrop-blur-md hover:bg-black/55"
                  aria-label={isModelPlaying ? "Pause animation" : "Play animation"}
                  onClick={(event) => {
                    event.stopPropagation();
                    setDemoPlaying((value) => !value);
                  }}
                >
                  <IconSwap active={isModelPlaying} on="pause" off="play" size={16} weight="Bold" />
                </Button>
              </div>
              {workingMusclesPanel}
            </div>
          )}
        </div>

        <footer className="mobile-player-dock">
          {undoToast && (
            <UndoThumbToast
              key={undoToast.key}
              toast={undoToast}
              onUndo={onUndoLastSet}
              onDismiss={onDismissUndoToast}
            />
          )}
          {hasDemo && timed && (
            <section className="flex items-center gap-2" aria-label={`${exercise.name} hold timer`}>
              <strong role="timer" className="mr-auto text-2xl tabular-nums">
                {formatElapsedTime(holdRemaining)}
              </strong>
              <Button type="button" className="h-11 min-w-20" onClick={onToggleTimer}>
                {running ? "Pause" : "Start"}
              </Button>
              <Button type="button" className="h-11" variant="outline" onClick={onResetTimer}>
                Reset
              </Button>
            </section>
          )}
          {mode === "active" && (
            <div className="mobile-active-context-line">
              <span>
                {lastTimeSets?.length
                  ? `Last time: ${lastTimeSets
                      .map((r, idx) => {
                        const w = lastTimeSetWeights[idx];
                        return w && w > 0 ? `${r}×${w}${weightUnit}` : String(r);
                      })
                      .join(" · ")}`
                  : "First session"}
              </span>
              <strong>Target: {exercise.target}</strong>
            </div>
          )}

          {mode === "active" && supportsLoad && (
            <div className="mobile-dock-row">
              <div
                className="mobile-rep-stepper w-full justify-between"
                role="group"
                aria-label={`Load in ${weightUnit}`}
              >
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  className="h-11 w-11 rounded-xl"
                  aria-label={`Decrease load (${weightUnit})`}
                  onClick={() =>
                    setSetWeight((value) => Math.max(0, Math.round((value - weightStep) * 10) / 10))
                  }
                >
                  −
                </Button>
                <strong>
                  <NumberFlow value={setWeight} /> <small>{weightUnit}</small>
                </strong>
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  className="h-11 w-11 rounded-xl"
                  aria-label={`Increase load (${weightUnit})`}
                  onClick={() =>
                    setSetWeight((value) =>
                      Math.min(500, Math.round((value + weightStep) * 10) / 10),
                    )
                  }
                >
                  +
                </Button>
              </div>
            </div>
          )}

          {mode === "active" ? (
            <div className="mobile-dock-row">
              <div
                className="mobile-rep-stepper"
                role="group"
                aria-label={timed ? "Seconds held" : "Repetitions completed"}
              >
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  className="h-11 w-11 rounded-xl"
                  aria-label={`Decrease ${timed ? "seconds" : "reps"}`}
                  onClick={() => setSetReps((value) => Math.max(1, value - stepAmount))}
                >
                  −
                </Button>
                <strong>
                  <NumberFlow value={setReps} /> <small>{timed ? "sec" : "reps"}</small>
                </strong>
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  className="h-11 w-11 rounded-xl"
                  aria-label={`Increase ${timed ? "seconds" : "reps"}`}
                  onClick={() => setSetReps((value) => Math.min(300, value + stepAmount))}
                >
                  +
                </Button>
              </div>
              <Button
                type="button"
                className="h-14 flex-1 rounded-xl font-semibold"
                onClick={() => {
                  unlockTimerAudio();
                  navigator.vibrate?.(20);
                  triggerHaptic(20);
                  onCompleteSet(setReps, supportsLoad && setWeight > 0 ? setWeight : undefined);
                }}
              >
                Log set
              </Button>
            </div>
          ) : (
            <div className="mobile-dock-row">
              {isComplete ? (
                <Button
                  type="button"
                  className={`h-14 w-full rounded-xl font-semibold ${restFinished ? "flash" : ""}`}
                  onClick={nextExercise ? () => onNextExercise(nextExercise.id) : onFinishWorkout}
                >
                  {nextExercise ? `Next: ${nextExercise.name} →` : "Finish workout"}
                </Button>
              ) : (
                <Button
                  type="button"
                  className={`h-14 w-full rounded-xl font-semibold ${restFinished ? "flash" : ""}`}
                  onClick={onSkipRest}
                >
                  {restFinished ? `Start set ${setIndex + 1}` : "Skip rest"}
                </Button>
              )}
            </div>
          )}
        </footer>
      </div>

      {anatomy && (
        <MuscleInspector
          open={showInspector}
          selected={inspection}
          primary={anatomy.primary}
          onClose={() => setInspectorOpen(false)}
          onClear={() => setInspection([])}
          onToggle={(id) => {
            setSelectedMuscleState({ exerciseId: exercise.id, muscle: null });
            setInspection((current) =>
              current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
            );
          }}
        />
      )}
      <FullCueDialog
        open={fullCueOpen}
        cueSummary={media.cueSummary}
        exercise={exercise}
        variant={exercise.variant}
        onClose={() => setFullCueOpen(false)}
        onChangeLevel={(nextLevel) => onChangeLevel?.(exercise.id, nextLevel)}
      />
    </main>
  );
}
