import { useEffect, useRef, useState } from "react";
import { TopBar } from "../components/navigation/AppNavigation";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../components/ui/collapsible";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../components/ui/dropdown-menu";
import { Icon, IconSwap } from "../components/ui/Icon";
import { Input } from "../components/ui/input";
import { Separator } from "../components/ui/separator";
import { EXERCISES } from "../data/training";
import {
  estimateSessionMinutes,
  getDefaultScheduleDays,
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
  getPlanWeek,
  getSessionPlanIds,
} from "../features/workout/utils/workoutSession";
import { useRubberBand } from "../hooks/useRubberBand";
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
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-11 px-2.5 rounded-lg text-xs font-medium"
          onClick={toast.onUndo}
        >
          Undo
        </Button>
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
  onCreateCustomExercise,
  onUpdateSchedule,
}: {
  state: AppState;
  target: number;
  currentWeekLogs: LogEntry[];
  activeSession: number;
  hasActiveWorkout: boolean;
  activeWorkoutLabel: string;
  onOpenProfile: (source: HTMLElement) => void;
  onStartSession: (sessionIndex: number, source?: HTMLElement) => void;
  onResumeWorkout: (source?: HTMLElement) => void;
  onChangeSessionPlan: (sessionIndex: number, nextIds: string[]) => void;
  onUpdateOverride: (exerciseId: string, patch: PlanOverride) => void;
  onChangeLevel?: (exerciseId: string, nextLevel: number) => void;
  onUpgradeTrack: (nextTrack: Level) => void;
  onCreateCustomExercise?: (exercise: Exercise) => void;
  onUpdateSchedule?: (scheduleDays: number[], reminderTime?: string | null) => void;
}) {
  const [selectedSession, setSelectedSession] = useState(() => Math.min(activeSession, target - 1));
  const [expandedExercise, setExpandedExercise] = useState<string | null>(null);
  const [editingExercise, setEditingExercise] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [recentAddedId, setRecentAddedId] = useState<string | null>(null);
  const [planToast, setPlanToast] = useState<PlanToast | null>(null);
  const rowRefs = useRef<Record<string, HTMLElement | null>>({});
  const feedbackTimerRef = useRef<number | null>(null);
  const plannedWeekLogs = currentWeekLogs.filter((entry) => entry.kind !== "body-part");

  useEffect(() => {
    if (selectedSession >= target) setSelectedSession(0);
  }, [selectedSession, target]);

  const weekNumber = getPlanWeek(state);
  const periodizationPhase = getPeriodizationPhase(weekNumber);
  const planIds = getSessionPlanIds(state, selectedSession);
  const planExercises = buildExercisesForIds(
    planIds,
    state.planOverrides,
    state.exerciseLevels,
    weekNumber,
    state.customExercises || [],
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

  const rubberRef = useRubberBand<HTMLElement>();

  return (
    <main ref={rubberRef} className="app-shell ios-tab-enter rubber-section">
      <TopBar
        profile={state.profile}
        onOpenProfile={onOpenProfile}
        subtitle={`${LEVEL_NAMES[state.track]} routine`}
      />
      <div className="mobile-plan-stack">
        <Card className="mobile-plan-summary rounded-2xl border bg-card p-4 gap-3">
          <div className="mobile-plan-summary-head">
            <div className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">This week&apos;s workout</span>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-11 px-3 rounded-xl text-xs font-medium"
                    />
                  }
                >
                  <span>Session {selectedSession + 1}</span>
                  {plannedWeekLogs.some((entry) => entry.session === selectedSession) && (
                    <Icon name="check" size={14} weight="Bold" />
                  )}
                  <Icon name="down" size={14} />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  {Array.from({ length: target }, (_, index) => {
                    const sessionDone = plannedWeekLogs.some((entry) => entry.session === index);
                    const isRunning = Boolean(
                      hasActiveWorkout &&
                      !state.mobileBodyPartName &&
                      state.mobileSessionIndex === index,
                    );
                    const count = getSessionPlanIds(state, index).length;
                    return (
                      <DropdownMenuItem
                        key={index}
                        onClick={() => {
                          setSelectedSession(index);
                          setExpandedExercise(null);
                          setEditingExercise(null);
                        }}
                      >
                        <div className="flex flex-1 flex-col">
                          <span className="font-medium">Session {index + 1}</span>
                          <span className="text-xs text-muted-foreground">
                            {count} exercise{count === 1 ? "" : "s"}
                            {isRunning ? " · In progress" : ""}
                          </span>
                        </div>
                        {sessionDone && <Icon name="check" size={14} weight="Bold" />}
                      </DropdownMenuItem>
                    );
                  })}
                </DropdownMenuContent>
              </DropdownMenu>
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
          <Button
            data-origin={`plan-session-${selectedSession}`}
            data-origin-id={`plan-session-${selectedSession}`}
            type="button"
            className="w-full h-12 rounded-xl font-semibold"
            onClick={(event) => {
              const source = event.currentTarget;
              if (!planExercises.length) {
                setPickerOpen(true);
                return;
              }
              if (isViewingActiveWorkout) {
                onResumeWorkout(source);
                return;
              }
              onStartSession(selectedSession, source);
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
          </Button>
          {onUpdateSchedule && (
            <Collapsible open={scheduleOpen} onOpenChange={setScheduleOpen}>
              <Separator className="mb-2" />
              <CollapsibleTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-11 w-full justify-between rounded-xl px-2 text-xs font-medium text-muted-foreground hover:text-foreground"
                  />
                }
              >
                <span>
                  Schedule ·{" "}
                  {
                    (state.profile?.scheduleDays?.length
                      ? state.profile.scheduleDays
                      : getDefaultScheduleDays(target)
                    ).length
                  }{" "}
                  days/wk
                  {state.profile?.reminderTime ? ` · ${state.profile.reminderTime}` : ""}
                </span>
                <IconSwap active={scheduleOpen} on="up" off="down" size={14} />
              </CollapsibleTrigger>
              <CollapsibleContent className="flex flex-col gap-2.5 pt-2">
                <div
                  className="grid grid-cols-7 gap-1"
                  role="group"
                  aria-label="Weekly training days"
                >
                  {["M", "T", "W", "T", "F", "S", "S"].map((label, dayIdx) => {
                    const activeDays = state.profile?.scheduleDays?.length
                      ? state.profile.scheduleDays
                      : getDefaultScheduleDays(target);
                    const selected = activeDays.includes(dayIdx);
                    return (
                      <Button
                        key={dayIdx}
                        type="button"
                        size="sm"
                        variant={selected ? "default" : "outline"}
                        aria-pressed={selected}
                        className="h-11 rounded-xl px-0 text-xs font-semibold"
                        onClick={() => {
                          const next = selected
                            ? activeDays.filter((d) => d !== dayIdx)
                            : [...activeDays, dayIdx];
                          if (next.length === 0) return;
                          onUpdateSchedule(next);
                        }}
                      >
                        {label}
                      </Button>
                    );
                  })}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label className="flex flex-1 items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>Reminder</span>
                    <Input
                      type="time"
                      smoothCaret={false}
                      wrapperClassName="w-auto"
                      aria-label="Workout reminder time"
                      className="h-11 w-auto rounded-xl border-border bg-surface px-2.5 text-xs text-foreground"
                      value={state.profile?.reminderTime || ""}
                      onChange={(e) => {
                        const nextTime = e.target.value || null;
                        if (
                          nextTime &&
                          typeof Notification !== "undefined" &&
                          Notification.permission === "default"
                        ) {
                          void Notification.requestPermission().catch(() => {});
                        }
                        onUpdateSchedule(
                          state.profile?.scheduleDays?.length
                            ? state.profile.scheduleDays
                            : getDefaultScheduleDays(target),
                          nextTime,
                        );
                      }}
                    />
                  </label>
                  {state.profile?.reminderTime && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-11 rounded-xl px-3 text-xs text-muted-foreground"
                      onClick={() =>
                        onUpdateSchedule(
                          state.profile?.scheduleDays?.length
                            ? state.profile.scheduleDays
                            : getDefaultScheduleDays(target),
                          null,
                        )
                      }
                    >
                      Clear
                    </Button>
                  )}
                </div>
              </CollapsibleContent>
            </Collapsible>
          )}
        </Card>
        {state.progressionReady && nextTrack && (
          <Card className="mobile-progression-card rounded-2xl border bg-card p-4 gap-3">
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
            <Button
              type="button"
              className="w-full h-12 rounded-xl font-semibold"
              onClick={() => onUpgradeTrack(nextTrack)}
            >
              Upgrade to {LEVEL_NAMES[nextTrack]}
            </Button>
          </Card>
        )}
        <Card className="mobile-plan-exercises rounded-2xl border bg-card p-4 gap-3">
          <div className="mobile-section-heading">
            <div>
              <h2>Exercises</h2>
              <span>Tap an exercise for details</span>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-11 px-3 rounded-xl text-xs font-medium"
              onClick={() => setPickerOpen(true)}
            >
              <Icon name="plus" size={14} />
              <span>Add</span>
            </Button>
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
              const existingOverride = state.planOverrides?.[exercise.id];
              const baseSets = existingOverride?.sets ?? 3;
              const baseRest = existingOverride?.rest ?? 90;
              const updateVolume = (patch: Partial<PlanOverride>) =>
                onUpdateOverride(exercise.id, {
                  sets:
                    patch.sets !== undefined
                      ? Math.min(6, Math.max(1, patch.sets - periodizationPhase.setsDelta))
                      : baseSets,
                  reps: patch.reps !== undefined ? patch.reps : repsValue,
                  rest:
                    patch.rest !== undefined
                      ? Math.min(
                          300,
                          Math.max(30, patch.rest - periodizationPhase.restDeltaSeconds),
                        )
                      : baseRest,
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
                    <IconSwap active={open} on="up" off="down" size={16} />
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
                              <Button
                                type="button"
                                size="icon"
                                variant="outline"
                                className="h-11 w-11 rounded-xl"
                                aria-label="Decrease sets"
                                disabled={setsCount <= 1}
                                onClick={() => updateVolume({ sets: Math.max(1, setsCount - 1) })}
                              >
                                −
                              </Button>
                              <strong>{setsCount}</strong>
                              <Button
                                type="button"
                                size="icon"
                                variant="outline"
                                className="h-11 w-11 rounded-xl"
                                aria-label="Increase sets"
                                disabled={setsCount >= 6}
                                onClick={() => updateVolume({ sets: Math.min(6, setsCount + 1) })}
                              >
                                +
                              </Button>
                            </div>
                          </div>
                          <div className="mobile-plan-editor-row">
                            <span>{timed ? "Hold" : "Reps"}</span>
                            <div className="mobile-plan-editor-stepper">
                              <Button
                                type="button"
                                size="icon"
                                variant="outline"
                                className="h-11 w-11 rounded-xl"
                                aria-label={`Decrease ${timed ? "hold seconds" : "reps"}`}
                                disabled={repsValue <= repStep}
                                onClick={() =>
                                  updateVolume({ reps: Math.max(repStep, repsValue - repStep) })
                                }
                              >
                                −
                              </Button>
                              <strong>{timed ? `${repsValue} sec` : repsValue}</strong>
                              <Button
                                type="button"
                                size="icon"
                                variant="outline"
                                className="h-11 w-11 rounded-xl"
                                aria-label={`Increase ${timed ? "hold seconds" : "reps"}`}
                                disabled={repsValue >= 300}
                                onClick={() =>
                                  updateVolume({ reps: Math.min(300, repsValue + repStep) })
                                }
                              >
                                +
                              </Button>
                            </div>
                          </div>
                          <div className="mobile-plan-editor-row">
                            <span>Rest</span>
                            <div className="mobile-plan-editor-stepper">
                              <Button
                                type="button"
                                size="icon"
                                variant="outline"
                                className="h-11 w-11 rounded-xl"
                                aria-label="Decrease rest"
                                disabled={restSeconds <= 30}
                                onClick={() =>
                                  updateVolume({ rest: Math.max(30, restSeconds - 15) })
                                }
                              >
                                −
                              </Button>
                              <strong>{formatRestShort(restSeconds)}</strong>
                              <Button
                                type="button"
                                size="icon"
                                variant="outline"
                                className="h-11 w-11 rounded-xl"
                                aria-label="Increase rest"
                                disabled={restSeconds >= 300}
                                onClick={() =>
                                  updateVolume({ rest: Math.min(300, restSeconds + 15) })
                                }
                              >
                                +
                              </Button>
                            </div>
                          </div>
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <Button
                          type="button"
                          size="sm"
                          variant={editing ? "default" : "outline"}
                          className="h-11 px-3 rounded-xl text-xs font-medium"
                          aria-expanded={editing}
                          onClick={() => setEditingExercise(editing ? null : exercise.id)}
                        >
                          {editing ? "Done" : "Edit"}
                        </Button>
                        {exercise.variant?.hasEasier && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-11 px-3 rounded-xl text-xs font-medium"
                            onClick={() => onChangeLevel?.(exercise.id, exercise.variant.level - 1)}
                          >
                            Easier
                          </Button>
                        )}
                        {exercise.variant?.hasHarder && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-11 px-3 rounded-xl text-xs font-medium"
                            onClick={() => onChangeLevel?.(exercise.id, exercise.variant.level + 1)}
                          >
                            Harder
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-11 px-3 rounded-xl text-xs font-medium"
                          onClick={() => swapExercise(index)}
                          disabled={planExercises.length >= EXERCISES.length}
                        >
                          Swap
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="outline"
                          className="h-11 w-11 rounded-xl"
                          aria-label={`Move ${exercise.name} up`}
                          onClick={() => moveExercise(index, -1)}
                          disabled={index === 0}
                        >
                          ↑
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="outline"
                          className="h-11 w-11 rounded-xl"
                          aria-label={`Move ${exercise.name} down`}
                          onClick={() => moveExercise(index, 1)}
                          disabled={index === planExercises.length - 1}
                        >
                          ↓
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          className="h-11 px-3 rounded-xl text-xs font-medium"
                          onClick={() => removeExercise(index)}
                        >
                          <Icon name="trash" size={14} />
                          <span>Remove</span>
                        </Button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </Card>
      </div>
      <ExercisePickerDialog
        open={pickerOpen}
        sessionNumber={selectedSession + 1}
        planIds={planIds}
        customExercises={state.customExercises || []}
        onClose={() => setPickerOpen(false)}
        onAddExercise={addExerciseToPlan}
        onCreateCustomExercise={onCreateCustomExercise}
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
