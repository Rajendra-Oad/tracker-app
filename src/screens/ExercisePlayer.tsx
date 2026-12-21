import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { RotateCcw, Volume2, VolumeX } from "lucide-react";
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
import { getExerciseMedia } from "../data/exerciseMedia";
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
  onBack: () => void;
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
  const stageSlotRef = useRubberBand<HTMLDivElement>();
  const running = Boolean(timerStartedAt);
  const nowMs = useLiveNow(Boolean(timerStartedAt || restEndsAt), 500);
  const elapsed =
    (timerBase || 0) +
    (timerStartedAt ? Math.max(0, Math.floor((nowMs - timerStartedAt) / 1000)) : 0);
  const restSeconds = restEndsAt ? Math.max(0, Math.ceil((restEndsAt - nowMs) / 1000)) : 0;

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
      sentinel?.release?.().catch(() => {});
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

  const isModelPlaying = mode === "active" && !timed && demoPlaying;
  const show3DStage = has3DModel && !prefer2D;
  const selectedMuscle =
    selectedMuscleState.exerciseId === exercise.id ? selectedMuscleState.muscle : null;
  const toggleSelectedMuscle = (muscleName: string) => {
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
    <Card className="rounded-2xl border bg-card p-3.5 gap-2.5">
      <div className="mobile-muscle-live-head">
        <div>
          <strong>Working muscles</strong>
          {exercise.variation && <span>{exercise.variation}</span>}
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-11 px-3 rounded-xl text-xs font-medium"
          aria-label={`Open form guide for ${exercise.name}`}
          onClick={() => setFullCueOpen(true)}
        >
          <Icon name="info" size={14} />
          <span>Form guide</span>
        </Button>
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
    <main className="mobile-player-shell">
      <header className="mobile-player-topbar">
        <Button
          type="button"
          size="icon"
          variant="outline"
          className="h-11 w-11 rounded-xl"
          aria-label={backLabel || "Back"}
          onClick={onBack}
        >
          <Icon name="left" size={18} />
        </Button>
        <div className="mobile-player-title-wrap">
          <h1>{exercise.name}</h1>
          <span>{headerSubtitle}</span>
        </div>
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
        <div ref={stageSlotRef} className="mobile-player-stage-slot rubber-section">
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
          ) : timed ? (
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
            <div className="mobile-active-stage-col">
              <div
                className="mobile-player-stage"
                onClick={() => setDemoPlaying((value) => !value)}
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
                        <div className="stage">
                          <Suspense fallback={null}>
                            {!model3DError && (
                              <ExerciseScene
                                key={`${exercise.id}-${model3DRetryKey}`}
                                exercise={exercise.name}
                                modelUrl={media.modelUrl}
                                groundContact={Boolean(media.groundContact)}
                                muscles={exercise.muscles}
                                theme={theme}
                                playing={isModelPlaying && show3DStage}
                                autoRotate={isModelPlaying && show3DStage}
                                slow={false}
                                speed={1}
                                loop
                                musclesVisible
                                selectedMuscle={selectedMuscle}
                                isolationMode={Boolean(selectedMuscle)}
                                cameraView="front"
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
                        loading3D={show3DStage && !model3DReady && !model3DError}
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
                {show3DStage && selectedMuscle && (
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
                      if (value) setPrefer2D(value === "2d");
                    }}
                    aria-label="View mode"
                    className="mobile-stage-mode-pill w-auto gap-0.5 rounded-xl border border-border bg-background/85 p-0.5"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <ToggleGroupItem
                      value="3d"
                      className="h-11 min-w-0 rounded-lg px-2.5 text-xs font-medium"
                    >
                      3D
                    </ToggleGroupItem>
                    <ToggleGroupItem
                      value="2d"
                      className="h-11 min-w-0 rounded-lg px-2.5 text-xs font-medium"
                    >
                      2D
                    </ToggleGroupItem>
                  </ToggleGroup>
                )}
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  className="mobile-stage-demo-pill h-11 w-11 rounded-xl"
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

      <FullCueDialog
        open={fullCueOpen}
        exercise={exercise}
        variant={exercise.variant}
        onClose={() => setFullCueOpen(false)}
        onChangeLevel={(nextLevel) => onChangeLevel?.(exercise.id, nextLevel)}
      />
    </main>
  );
}
