import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties } from "react";
import { ErrorBoundary } from "../components/ui/ErrorBoundary";
import { Icon } from "../components/ui/Icon";
import { FullCueDialog } from "../components/workout/WorkoutDialogs";
import { getExerciseMedia } from "../data/exerciseMedia";
import {
  formatElapsedTime,
  getMuscleTone,
  isTimedExercise,
  parseTargetReps,
} from "../features/dashboard/utils/dashboardUtils";
import { ExerciseIllustration } from "../features/exercise/components/ExerciseIllustration";
import { playTimerTone } from "../features/workout/utils/workoutSession";
import { useLiveNow } from "../hooks/useLiveNow";
import { useSwipeDismiss } from "../hooks/useSwipeDismiss";
import type { EffortRating, ResolvedExercise, UndoSetSnapshot } from "../types";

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
      className={`mobile-thumb-toast swipe-dismissible ${swipeState ? `swipe-${swipeState}` : ""}`}
      role="status"
      aria-live="polite"
      {...swipeProps}
    >
      <Icon name="check" size={16} weight="Bold" />
      <span>{toast.label}</span>
      <button type="button" onClick={onUndo}>
        Undo
      </button>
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
  theme,
  timerBase,
  timerStartedAt,
  restEndsAt,
  restTotalSeconds,
  restActiveForThis,
  setIndex,
  sets,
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
  theme: "light" | "dark";
  timerBase: number;
  timerStartedAt: number | null;
  restEndsAt: number | null;
  restTotalSeconds: number;
  restActiveForThis: boolean;
  setIndex: number;
  sets: Record<string, number>;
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
  onCompleteSet: (repsValue: number) => void;
  onUndoLastSet: () => void;
  onDismissUndoToast: () => void;
  onRateEffort: (exerciseId: string, rating: EffortRating) => void;
  onChangeLevel?: (exerciseId: string, nextLevel: number) => void;
  onAdjustRest: (delta: number) => void;
  onSkipRest: () => void;
}) {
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
  const defaultReps = parseTargetReps(exercise.target);
  const [setReps, setSetReps] = useState(defaultReps);
  const [demoPlaying, setDemoPlaying] = useState(true);
  const [prefer2D, setPrefer2D] = useState(false);
  const [selectedMuscleState, setSelectedMuscleState] = useState<{
    exerciseId: string | null;
    muscle: string | null;
  }>({
    exerciseId: null,
    muscle: null,
  });
  const [fullCueOpen, setFullCueOpen] = useState(false);
  const [restAnnouncement, setRestAnnouncement] = useState("");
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
  }, [exercise.id, setIndex, defaultReps]);

  useEffect(() => {
    setDemoPlaying(true);
    lastCueSecondRef.current = null;
  }, [exercise.id]);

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
      playTimerTone(660, 0.08);
    } else if (restSeconds === 0) {
      setRestAnnouncement("Rest complete. Ready for next set.");
      navigator.vibrate?.([140, 60, 140]);
      playTimerTone(880, 0.18);
    }
  }, [mode, restSeconds, restDuration]);

  const isModelPlaying = mode === "active" && !timed && demoPlaying;
  const media = getExerciseMedia(exercise.id);
  const has3DModel = Boolean(media.modelUrl);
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
  const muscleList = Array.isArray(exercise.muscles) ? exercise.muscles : [];
  const allActivationStats = [
    ...(Array.isArray(exercise.primary) ? exercise.primary : []),
    ...(Array.isArray(exercise.secondary) ? exercise.secondary : []),
    ...(Array.isArray(exercise.stabilizers) ? exercise.stabilizers : []),
  ];
  const fallbackWeights = [45, 28, 17, 10];
  const rawShares = muscleList.map((muscle, index) => {
    const stat = allActivationStats[index];
    const raw = Number(stat?.activation) || fallbackWeights[index] || 10;
    return { muscle, tone: getMuscleTone(muscle), raw };
  });
  const totalRaw = rawShares.reduce((sum, item) => sum + item.raw, 0) || 100;
  const muscleShares = rawShares.map((item, index) => ({
    ...item,
    pct: Math.max(4, Math.round((item.raw / totalRaw) * 100)),
    index,
  }));
  if (muscleShares.length > 0) {
    const sumPct = muscleShares.reduce((sum, item) => sum + item.pct, 0);
    muscleShares[0].pct = Math.max(4, muscleShares[0].pct + (100 - sumPct));
  }
  const selectedMuscleShare = selectedMuscle
    ? muscleShares.find((item) => item.muscle === selectedMuscle) || null
    : null;

  const workingMusclesPanel = (
    <div className="mobile-muscle-live-card">
      <div className="mobile-muscle-live-head">
        <div>
          <strong>Working muscles</strong>
          {exercise.variation && <span>{exercise.variation}</span>}
        </div>
        <button
          type="button"
          className="mobile-full-cue-btn"
          aria-label={`Open form guide for ${exercise.name}`}
          onClick={() => setFullCueOpen(true)}
        >
          <Icon name="info" size={15} />
          <span>Form guide</span>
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
                style={{ width: `${item.pct}%` }}
                aria-hidden="true"
              />
            ))}
          </div>
          <div className="mobile-muscle-tags">
            {muscleShares.map((item) => {
              const isSelected = show3DStage && selectedMuscle === item.muscle;
              if (!show3DStage) {
                return (
                  <span key={item.muscle} className="mobile-muscle-tag">
                    <i aria-hidden="true" data-tone={item.tone} />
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
                  <i aria-hidden="true" data-tone={item.tone} />
                  <span>{item.muscle}</span>
                  <b>{item.pct}%</b>
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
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
        <button
          type="button"
          className="mobile-back-button"
          aria-label={backLabel || "Back"}
          onClick={onBack}
        >
          <Icon name="left" size={20} />
        </button>
        <div className="mobile-player-title-wrap">
          <h1>{exercise.name}</h1>
          <span>{headerSubtitle}</span>
        </div>
        <button
          type="button"
          className="mobile-exit-btn"
          aria-label="Workout options"
          onClick={onExitSession}
        >
          <Icon name="more" size={20} />
        </button>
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

      <div
        className="mobile-set-pills"
        style={{ "--set-cols": Math.min(totalSets, 6) } as CSSProperties}
        role="list"
        aria-label="Exercise sets"
      >
        {setSlots.map((index) => {
          const logged = sets[`${exercise.id}-${index}`];
          const isNextDuringRest = mode === "rest" && !isComplete && index === setIndex;
          const isActive = mode === "active" && index === setIndex;
          return (
            <div
              key={index}
              role="listitem"
              aria-current={isActive ? "step" : undefined}
              className={`mobile-set-pill ${logged ? "done" : isActive ? "current" : isNextDuringRest ? "upnext" : ""}`}
            >
              {logged ? `✓ ${logged}` : `Set ${index + 1}`}
            </div>
          );
        })}
      </div>

      <div
        className={`mobile-player-workspace ios-step-${navDirection || "forward"}`}
        key={exercise.id}
      >
        <div className="mobile-player-stage-slot">
          {mode === "rest" ? (
            <section className="mobile-rest-open" aria-label="Rest timer">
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
                  <div className="mobile-rest-text-actions">
                    <button type="button" onClick={() => onAdjustRest(-15)}>
                      −15s
                    </button>
                    <button type="button" onClick={() => onAdjustRest(15)}>
                      +15s
                    </button>
                  </div>
                }
              />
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
                <div className="mobile-effort-pills">
                  {(["Easy", "Good", "Hard"] as EffortRating[]).map((rating) => (
                    <button
                      type="button"
                      key={rating}
                      aria-pressed={effortRating === rating}
                      className={effortRating === rating ? "on" : undefined}
                      onClick={() => onRateEffort(exercise.id, rating)}
                    >
                      {rating}
                    </button>
                  ))}
                </div>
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
                  <>
                    <button type="button" onClick={onToggleTimer}>
                      {running ? "Pause" : "Start"}
                    </button>
                    <button type="button" onClick={onResetTimer}>
                      Reset
                    </button>
                  </>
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
                      className={`mobile-stage-layer ${show3DStage ? "is-active" : "is-inactive"}`}
                      aria-hidden={!show3DStage}
                    >
                      <ErrorBoundary
                        resetKey={exercise.id}
                        fallback={
                          <ExerciseIllustration
                            exercise={exercise}
                            playing={isModelPlaying && show3DStage}
                            media={media}
                          />
                        }
                      >
                        <div className="stage">
                          <Suspense
                            fallback={
                              <div className="stage-loading">
                                <ExerciseIllustration
                                  exercise={exercise}
                                  playing={isModelPlaying && show3DStage}
                                  media={media}
                                  loading3D
                                />
                              </div>
                            }
                          >
                            <ExerciseScene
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
                            />
                          </Suspense>
                        </div>
                      </ErrorBoundary>
                    </div>
                    <div
                      className={`mobile-stage-layer ${!show3DStage ? "is-active" : "is-inactive"}`}
                      aria-hidden={show3DStage}
                    >
                      <ExerciseIllustration
                        exercise={exercise}
                        playing={isModelPlaying && !show3DStage}
                        media={media}
                      />
                    </div>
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
                    />
                    <span>{selectedMuscle}</span>
                    {selectedMuscleShare ? <b>{selectedMuscleShare.pct}%</b> : null}
                    <Icon name="close" size={14} />
                  </button>
                )}
                {has3DModel && (
                  <button
                    type="button"
                    className="mobile-stage-mode-pill"
                    aria-label={show3DStage ? "Switch to 2D form guide" : "Switch to 3D animation"}
                    onClick={(event) => {
                      event.stopPropagation();
                      setPrefer2D((value) => !value);
                    }}
                  >
                    {show3DStage ? "2D guide" : "3D view"}
                  </button>
                )}
                <button
                  type="button"
                  className="mobile-stage-demo-pill"
                  aria-label={isModelPlaying ? "Pause animation" : "Play animation"}
                  onClick={(event) => {
                    event.stopPropagation();
                    setDemoPlaying((value) => !value);
                  }}
                >
                  <Icon name={isModelPlaying ? "pause" : "play"} size={18} weight="Bold" />
                </button>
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
                {lastTimeSets?.length ? `Last time: ${lastTimeSets.join(" · ")}` : "First session"}
              </span>
              <strong>Target: {exercise.target}</strong>
            </div>
          )}

          {mode === "active" ? (
            <div className="mobile-dock-row">
              <div
                className="mobile-rep-stepper"
                role="group"
                aria-label={timed ? "Seconds held" : "Repetitions completed"}
              >
                <button
                  type="button"
                  aria-label={`Decrease ${timed ? "seconds" : "reps"}`}
                  onClick={() => setSetReps((value) => Math.max(1, value - stepAmount))}
                >
                  −
                </button>
                <strong>
                  {setReps} <small>{timed ? "sec" : "reps"}</small>
                </strong>
                <button
                  type="button"
                  aria-label={`Increase ${timed ? "seconds" : "reps"}`}
                  onClick={() => setSetReps((value) => Math.min(300, value + stepAmount))}
                >
                  +
                </button>
              </div>
              <button
                type="button"
                className="primary mobile-dock-cta"
                onClick={() => {
                  navigator.vibrate?.(20);
                  onCompleteSet(setReps);
                }}
              >
                Log set
              </button>
            </div>
          ) : (
            <div className="mobile-dock-row">
              {isComplete ? (
                <button
                  type="button"
                  className={`primary full mobile-dock-cta ${restFinished ? "flash" : ""}`}
                  onClick={nextExercise ? () => onNextExercise(nextExercise.id) : onFinishWorkout}
                >
                  {nextExercise ? `Next: ${nextExercise.name} →` : "Finish workout"}
                </button>
              ) : (
                <button
                  type="button"
                  className={`primary full mobile-dock-cta ${restFinished ? "flash" : ""}`}
                  onClick={onSkipRest}
                >
                  {restFinished ? `Start set ${setIndex + 1}` : "Skip rest"}
                </button>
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
