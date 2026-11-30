import { useEffect, useRef, useState } from "react";
import { TopBar } from "../components/navigation/AppNavigation";
import { Icon } from "../components/ui/Icon";
import { EXERCISES } from "../data/training";
import {
  estimateSessionMinutes,
  getWeekNumber,
  isTimedExercise,
  LEVEL_NAMES,
  parseTargetReps,
  TRACK_LEVELS,
} from "../features/dashboard/utils/dashboardUtils";
import {
  buildExercisesForIds,
  findSmartSwapExercise,
  formatRestShort,
  getPeriodizationPhase,
  getSessionPlanIds,
} from "../features/workout/utils/workoutSession";
import { useSwipeDismiss } from "../hooks/useSwipeDismiss";
import { ExercisePickerDialog } from "./ExercisePickerDialog";
import type { AppState, Exercise, Level, LogEntry, PlanOverride } from "../types";

interface PlanToast {
  message: string;
  onUndo?: () => void;
}

function PlanFeedbackToast({ toast, onDismiss }: { toast: PlanToast; onDismiss: () => void }) {
  const { ref, swipeState, swipeProps } = useSwipeDismiss({
    edge: "bottom",
    onDismiss,
  });

  return (
    <div
      ref={ref}
      className={`mobile-plan-toast swipe-dismissible ${swipeState ? `swipe-${swipeState}` : ""}`}
      role="status"
      aria-live="polite"
      {...swipeProps}
    >
      <Icon name="check" size={16} weight="Bold" />
      <span>{toast.message}</span>
      {toast.onUndo && (
        <button type="button" onClick={toast.onUndo}>
          Undo
        </button>
      )}
    </div>
  );
}

export function Plan({
  state,
  target,
  currentWeekLogs,
  activeSession,
  hasActiveWorkout,
  activeWorkoutLabel,
  onOpenProfile,
  onStartSession,
  onResumeWorkout,
  onChangeSessionPlan,
  onUpdateOverride,
  onChangeLevel,
  onUpgradeTrack,
}: {
  state: AppState;
  target: number;
  currentWeekLogs: LogEntry[];
  activeSession: number;
  hasActiveWorkout: boolean;
  activeWorkoutLabel: string;
  onOpenProfile: () => void;
  onStartSession: (sessionIndex: number) => void;
  onResumeWorkout: () => void;
  onChangeSessionPlan: (sessionIndex: number, nextIds: string[]) => void;
  onUpdateOverride: (exerciseId: string, patch: PlanOverride) => void;
  onChangeLevel?: (exerciseId: string, nextLevel: number) => void;
  onUpgradeTrack: (nextTrack: Level) => void;
}) {
  const [selectedSession, setSelectedSession] = useState(() => Math.min(activeSession, target - 1));
  const [expandedExercise, setExpandedExercise] = useState<string | null>(null);
  const [editingExercise, setEditingExercise] = useState<string | null>(null);
  const [sessionMenuOpen, setSessionMenuOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [recentAddedId, setRecentAddedId] = useState<string | null>(null);
  const [planToast, setPlanToast] = useState<PlanToast | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const rowRefs = useRef<Record<string, HTMLElement | null>>({});
  const feedbackTimerRef = useRef<number | null>(null);
  const plannedWeekLogs = currentWeekLogs.filter((entry) => entry.kind !== "body-part");

  useEffect(() => {
    if (selectedSession >= target) setSelectedSession(0);
  }, [selectedSession, target]);

  useEffect(() => {
    if (!sessionMenuOpen) return undefined;
    const handlePointerDown = (event: PointerEvent) => {
      if (!dropdownRef.current?.contains(event.target as Node)) setSessionMenuOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSessionMenuOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [sessionMenuOpen]);

  const weekNumber = getWeekNumber(state.profile?.planStartedAt || state.log?.[0]?.d || Date.now());
  const periodizationPhase = getPeriodizationPhase(weekNumber);
  const planIds = getSessionPlanIds(state, selectedSession);
  const planExercises = buildExercisesForIds(
    planIds,
    state.planOverrides,
    state.exerciseLevels,
    weekNumber,
  );
  const estimatedMinutes = estimateSessionMinutes(planExercises);
  const activeSetsCount = Object.values(state.sets || {}).filter((val) => Number(val) > 0).length;
  const isViewingActiveWorkout = Boolean(
    hasActiveWorkout && !state.mobileBodyPartName && state.mobileSessionIndex === selectedSession,
  );
  const latestSessionLog = [...currentWeekLogs]
    .reverse()
    .find((entry) => entry.kind !== "body-part" && entry.session === selectedSession);
  const completedExercises = new Set<string>([
    ...(latestSessionLog?.exercises || []),
    ...(isViewingActiveWorkout
      ? planExercises
          .filter((item) => {
            const count = item.setsCount || 3;
            return Array.from({ length: count }, (_, idx) => idx).every((idx) =>
              Boolean(state.sets?.[`${item.id}-${idx}`]),
            );
          })
          .map((item) => item.id)
      : []),
  ]);
  const completedCount = planExercises.filter((item) => completedExercises.has(item.id)).length;
  const hasLoggedProgress = completedCount > 0 || (isViewingActiveWorkout && activeSetsCount > 0);
  const trackIndex = TRACK_LEVELS.indexOf(state.track);
  const nextTrack =
    trackIndex >= 0 && trackIndex < TRACK_LEVELS.length - 1 ? TRACK_LEVELS[trackIndex + 1] : null;

  const showPlanToast = (toast: PlanToast, duration: number = 2800) => {
    setPlanToast(toast);
    if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = window.setTimeout(() => {
      setRecentAddedId(null);
      setPlanToast(null);
    }, duration);
  };

  const swapExercise = (index: number) => {
    const current = planExercises[index];
    const replacement = findSmartSwapExercise(current, planIds, state.profile?.equipment);
    if (!replacement) return;
    if (expandedExercise === current?.id) setExpandedExercise(replacement.id);
    if (editingExercise === current?.id) setEditingExercise(null);
    onChangeSessionPlan(
      selectedSession,
      planIds.map((id, itemIndex) => (itemIndex === index ? replacement.id : id)),
    );
    showPlanToast({ message: `Swapped to "${replacement.name}"` }, 2400);
  };

  const removeExercise = (index: number) => {
    const removedId = planIds[index];
    const removedExercise = EXERCISES.find((item) => item.id === removedId);
    const snapshotIds = [...planIds];
    const snapshotSession = selectedSession;
    if (expandedExercise === removedId) setExpandedExercise(null);
    if (editingExercise === removedId) setEditingExercise(null);
    onChangeSessionPlan(
      selectedSession,
      planIds.filter((_, itemIndex) => itemIndex !== index),
    );
    showPlanToast(
      {
        message: `Removed "${removedExercise?.name || "exercise"}"`,
        onUndo: () => {
          onChangeSessionPlan(snapshotSession, snapshotIds);
          setPlanToast(null);
        },
      },
      5000,
    );
  };

  const addExerciseToPlan = (exercise: Exercise) => {
    if (!exercise || planIds.includes(exercise.id)) return;
    onChangeSessionPlan(selectedSession, [...planIds, exercise.id]);
    setRecentAddedId(exercise.id);
    showPlanToast({ message: `Added "${exercise.name}" to Session ${selectedSession + 1}` }, 2600);
    window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        rowRefs.current[exercise.id]?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 60);
    });
  };

  useEffect(
    () => () => {
      if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    },
    [],
  );

  const moveExercise = (index: number, direction: number) => {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= planIds.length) return;
    const next = [...planIds];
    [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
    onChangeSessionPlan(selectedSession, next);
  };

  return (
    <main className="app-shell ios-tab-enter">
      <TopBar
        profile={state.profile}
        onOpenProfile={onOpenProfile}
        subtitle={`${LEVEL_NAMES[state.track]} routine`}
      />
      <div className="mobile-plan-stack">
        <section className="mobile-plan-summary card">
          <div className="mobile-plan-summary-head">
            <div className="mobile-session-dropdown" ref={dropdownRef}>
              <span className="muted">This week&apos;s workout</span>
              <button
                type="button"
                className="mobile-session-dropdown-trigger"
                aria-haspopup="listbox"
                aria-expanded={sessionMenuOpen}
                onClick={() => setSessionMenuOpen((value) => !value)}
              >
                <span>Session {selectedSession + 1}</span>
                {plannedWeekLogs.some((entry) => entry.session === selectedSession) && (
                  <Icon name="check" size={14} weight="Bold" />
                )}
                <Icon name="down" size={16} />
              </button>
              {sessionMenuOpen && (
                <div
                  className="mobile-session-dropdown-menu"
                  role="listbox"
                  aria-label="Choose weekly session"
                >
                  {Array.from({ length: target }, (_, index) => {
                    const sessionDone = plannedWeekLogs.some((entry) => entry.session === index);
                    const isRunning = Boolean(
                      hasActiveWorkout &&
                      !state.mobileBodyPartName &&
                      state.mobileSessionIndex === index,
                    );
                    const active = selectedSession === index;
                    const count = getSessionPlanIds(state, index).length;
                    return (
                      <button
                        type="button"
                        role="option"
                        aria-selected={active}
                        key={index}
                        className={`mobile-session-option ${active ? "on" : ""}`}
                        onClick={() => {
                          setSelectedSession(index);
                          setSessionMenuOpen(false);
                          setExpandedExercise(null);
                          setEditingExercise(null);
                        }}
                      >
                        <span>
                          <strong>Session {index + 1}</strong>
                          <small>
                            {count} exercise{count === 1 ? "" : "s"}
                            {isRunning ? " · In progress" : ""}
                          </small>
                        </span>
                        {sessionDone ? (
                          <Icon name="check" size={16} weight="Bold" />
                        ) : active ? (
                          <i className="mobile-session-dot" aria-hidden="true" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            <span className="chip">
              {periodizationPhase.name} ·{" "}
              {plannedWeekLogs.length >= target
                ? "Goal met"
                : `${plannedWeekLogs.length}/${target}`}
            </span>
          </div>
          <div
            className="mobile-plan-progress"
            role="progressbar"
            aria-label="Workout plan progress"
            aria-valuemin={0}
            aria-valuemax={Math.max(1, planExercises.length)}
            aria-valuenow={completedCount}
          >
            <span
              style={{
                width: `${planExercises.length ? (completedCount / planExercises.length) * 100 : 0}%`,
              }}
            />
          </div>
          <div className="mobile-plan-progress-label">
            <span>
              {completedCount} of {planExercises.length} exercises complete
            </span>
            <span>{planExercises.length ? `About ${estimatedMinutes} min` : "0 min"}</span>
          </div>
          {hasActiveWorkout && !isViewingActiveWorkout && (
            <p className="mobile-plan-active-note">
              {activeWorkoutLabel} is currently in progress.
            </p>
          )}
          <button
            type="button"
            className="primary full"
            onClick={() => {
              if (!planExercises.length) {
                setPickerOpen(true);
                return;
              }
              if (isViewingActiveWorkout) {
                onResumeWorkout();
                return;
              }
              onStartSession(selectedSession);
            }}
          >
            {!planExercises.length
              ? "Add exercises"
              : isViewingActiveWorkout
                ? `Resume Session ${selectedSession + 1}`
                : hasActiveWorkout
                  ? `Start Session ${selectedSession + 1}`
                  : hasLoggedProgress
                    ? "Continue workout"
                    : "Start workout"}
          </button>
        </section>
        {state.progressionReady && nextTrack && (
          <section className="card mobile-progression-card">
            <div className="mobile-section-heading">
              <h2>Ready for {LEVEL_NAMES[nextTrack]}</h2>
              <span>
                {LEVEL_NAMES[state.track]} → {LEVEL_NAMES[nextTrack]}
              </span>
            </div>
            <p className="muted mt-2 mb-3">
              You hit all target reps in your last session. Step up to harder variations whenever
              you&apos;re ready.
            </p>
            <button
              type="button"
              className="primary full"
              onClick={() => onUpgradeTrack(nextTrack)}
            >
              Upgrade to {LEVEL_NAMES[nextTrack]}
            </button>
          </section>
        )}
        <section className="mobile-plan-exercises card">
          <div className="mobile-section-heading">
            <div>
              <h2>Exercises</h2>
              <span>Tap an exercise for details</span>
            </div>
            <button type="button" className="mobile-add-pill" onClick={() => setPickerOpen(true)}>
              <Icon name="plus" size={14} />
              <span>Add</span>
            </button>
          </div>
          <div className="mobile-plan-exercise-list">
            {!planExercises.length && (
              <p className="mobile-plan-empty">
                No exercises in Session {selectedSession + 1} yet. Tap Add above to build it.
              </p>
            )}
            {planExercises.map((exercise, index) => {
              const complete = completedExercises.has(exercise.id);
              const open = expandedExercise === exercise.id;
              const editing = editingExercise === exercise.id;
              const highlighted = recentAddedId === exercise.id;
              const timed = isTimedExercise(exercise);
              const setsCount = exercise.setsCount || 3;
              const repsValue = parseTargetReps(exercise.target);
              const restSeconds = exercise.restSeconds || 90;
              const repStep = timed ? 5 : 1;
              const updateVolume = (patch: Partial<PlanOverride>) =>
                onUpdateOverride(exercise.id, {
                  sets: setsCount,
                  reps: repsValue,
                  rest: restSeconds,
                  ...patch,
                });
              return (
                <article
                  ref={(el) => {
                    rowRefs.current[exercise.id] = el;
                  }}
                  className={`mobile-plan-exercise ${complete ? "completed" : ""} ${highlighted ? "newly-added" : ""}`}
                  key={exercise.id}
                >
                  <button
                    type="button"
                    className="mobile-plan-exercise-trigger"
                    aria-expanded={open}
                    onClick={() => {
                      setExpandedExercise(open ? null : exercise.id);
                      if (open && editing) setEditingExercise(null);
                    }}
                  >
                    <span className="mobile-plan-exercise-index">
                      {complete ? <Icon name="check" size={14} weight="Bold" /> : index + 1}
                    </span>
                    <span>
                      <strong>{exercise.name}</strong>
                      <small>
                        {timed
                          ? `${setsCount} × ${exercise.target}`
                          : `${setsCount} × ${exercise.target} reps`}{" "}
                        · Rest {formatRestShort(restSeconds)}
                      </small>
                    </span>
                    <Icon name="down" size={16} />
                  </button>
                  {open && (
                    <div className="mobile-plan-exercise-details">
                      <p>{exercise.description}</p>
                      <p className="mobile-plan-muscles-line">{exercise.muscles.join(" · ")}</p>
                      {editing && (
                        <div
                          className="mobile-plan-editor"
                          role="group"
                          aria-label={`Customize ${exercise.name} volume`}
                        >
                          <div className="mobile-plan-editor-row">
                            <span>Sets</span>
                            <div className="mobile-plan-editor-stepper">
                              <button
                                type="button"
                                aria-label="Decrease sets"
                                disabled={setsCount <= 1}
                                onClick={() => updateVolume({ sets: Math.max(1, setsCount - 1) })}
                              >
                                −
                              </button>
                              <strong>{setsCount}</strong>
                              <button
                                type="button"
                                aria-label="Increase sets"
                                disabled={setsCount >= 6}
                                onClick={() => updateVolume({ sets: Math.min(6, setsCount + 1) })}
                              >
                                +
                              </button>
                            </div>
                          </div>
                          <div className="mobile-plan-editor-row">
                            <span>{timed ? "Hold" : "Reps"}</span>
                            <div className="mobile-plan-editor-stepper">
                              <button
                                type="button"
                                aria-label={`Decrease ${timed ? "hold seconds" : "reps"}`}
                                disabled={repsValue <= repStep}
                                onClick={() =>
                                  updateVolume({ reps: Math.max(repStep, repsValue - repStep) })
                                }
                              >
                                −
                              </button>
                              <strong>{timed ? `${repsValue} sec` : repsValue}</strong>
                              <button
                                type="button"
                                aria-label={`Increase ${timed ? "hold seconds" : "reps"}`}
                                disabled={repsValue >= 300}
                                onClick={() =>
                                  updateVolume({ reps: Math.min(300, repsValue + repStep) })
                                }
                              >
                                +
                              </button>
                            </div>
                          </div>
                          <div className="mobile-plan-editor-row">
                            <span>Rest</span>
                            <div className="mobile-plan-editor-stepper">
                              <button
                                type="button"
                                aria-label="Decrease rest"
                                disabled={restSeconds <= 30}
                                onClick={() =>
                                  updateVolume({ rest: Math.max(30, restSeconds - 15) })
                                }
                              >
                                −
                              </button>
                              <strong>{formatRestShort(restSeconds)}</strong>
                              <button
                                type="button"
                                aria-label="Increase rest"
                                disabled={restSeconds >= 300}
                                onClick={() =>
                                  updateVolume({ rest: Math.min(300, restSeconds + 15) })
                                }
                              >
                                +
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                      <div className="mobile-plan-actions">
                        <button
                          type="button"
                          className={editing ? "on" : undefined}
                          aria-expanded={editing}
                          onClick={() => setEditingExercise(editing ? null : exercise.id)}
                        >
                          {editing ? "Done" : "Edit"}
                        </button>
                        {exercise.variant?.hasEasier && (
                          <button
                            type="button"
                            onClick={() => onChangeLevel?.(exercise.id, exercise.variant.level - 1)}
                          >
                            Easier
                          </button>
                        )}
                        {exercise.variant?.hasHarder && (
                          <button
                            type="button"
                            onClick={() => onChangeLevel?.(exercise.id, exercise.variant.level + 1)}
                          >
                            Harder
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => swapExercise(index)}
                          disabled={planExercises.length >= EXERCISES.length}
                        >
                          Swap
                        </button>
                        <button
                          type="button"
                          aria-label={`Move ${exercise.name} up`}
                          onClick={() => moveExercise(index, -1)}
                          disabled={index === 0}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          aria-label={`Move ${exercise.name} down`}
                          onClick={() => moveExercise(index, 1)}
                          disabled={index === planExercises.length - 1}
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          className="mobile-plan-remove"
                          onClick={() => removeExercise(index)}
                        >
                          <Icon name="trash" size={14} />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      </div>
      <ExercisePickerDialog
        open={pickerOpen}
        sessionNumber={selectedSession + 1}
        planIds={planIds}
        onClose={() => setPickerOpen(false)}
        onAddExercise={addExerciseToPlan}
      />
      {planToast && (
        <PlanFeedbackToast
          key={planToast.message}
          toast={planToast}
          onDismiss={() => {
            if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
            setPlanToast(null);
          }}
        />
      )}
    </main>
  );
}
