import { Fragment, useEffect, useState } from "react";
import { formatLogEntryTitle } from "../../app/appState";
import { EXERCISES } from "../../data/training";
import { formatElapsedTime, isTimedExercise } from "../../features/dashboard/utils/dashboardUtils";
import type { ExerciseVariantInfo, LogEntry, ResolvedExercise } from "../../types";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../ui/alert-dialog";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "../ui/drawer";
import { Icon } from "../ui/Icon";
import { Separator } from "../ui/separator";

export function FullCueDialog({
  open,
  cueSummary,
  exercise,
  variant,
  onClose,
  onChangeLevel,
}: {
  open: boolean;
  cueSummary?: string;
  exercise: ResolvedExercise | null | undefined;
  variant?: ExerciseVariantInfo | null;
  onClose: () => void;
  onChangeLevel?: (nextLevel: number) => void;
}) {
  if (!exercise) return null;

  return (
    <Drawer
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      showSwipeHandle
    >
      <DrawerContent className="max-h-[88dvh] rounded-t-3xl">
        <DrawerHeader className="flex-row items-center gap-3 px-5 pt-2 pb-3 group-data-[swipe-axis=y]/drawer-popup:text-left">
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-secondary text-foreground"
            aria-hidden="true"
          >
            <Icon name="info" size={18} />
          </span>
          <div className="min-w-0 flex-1 text-left">
            <DrawerTitle className="truncate text-base font-semibold text-foreground">
              {exercise.name}
            </DrawerTitle>
            <p className="truncate text-xs text-muted-foreground">
              {exercise.variation} · Target {exercise.target}
            </p>
          </div>
          <Button
            type="button"
            size="icon"
            variant="outline"
            className="h-11 w-11 shrink-0 rounded-xl"
            aria-label="Close form guide"
            onClick={onClose}
          >
            <Icon name="close" size={16} />
          </Button>
        </DrawerHeader>
        <div className="flex flex-col gap-5 overflow-y-auto px-5 pt-1 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]">
          <div className="space-y-1 text-sm leading-relaxed">
            {cueSummary && <p className="font-medium">{cueSummary}</p>}
            <p className="text-muted-foreground">{exercise.description}</p>
          </div>
          {Array.isArray(exercise.technique) && exercise.technique.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                How to do it
              </h3>
              <ol className="mobile-cue-steps">
                {exercise.technique.map((step, index) => (
                  <li key={step}>
                    <span>{index + 1}</span>
                    <p>{step}</p>
                  </li>
                ))}
              </ol>
            </div>
          )}
          {Array.isArray(exercise.muscles) && exercise.muscles.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Muscles worked
              </h3>
              <p className="text-sm text-foreground">{exercise.muscles.join(" · ")}</p>
            </div>
          )}
          {variant && (variant.hasEasier || variant.hasHarder) && (
            <div className="flex flex-col gap-2">
              <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Change difficulty
              </h3>
              <div className="grid grid-cols-2 gap-2.5">
                <Button
                  type="button"
                  variant="secondary"
                  className="min-h-12 h-auto w-full flex-col items-start justify-center gap-0.5 rounded-xl px-3.5 py-2.5 text-left whitespace-normal"
                  disabled={!variant.hasEasier}
                  onClick={() => onChangeLevel?.(variant.level - 1)}
                >
                  <span className="text-xs font-semibold">Easier</span>
                  {variant.nextEasier && (
                    <span className="line-clamp-1 text-[11px] font-normal text-muted-foreground">
                      {variant.nextEasier.variation}
                    </span>
                  )}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  className="min-h-12 h-auto w-full flex-col items-start justify-center gap-0.5 rounded-xl px-3.5 py-2.5 text-left whitespace-normal"
                  disabled={!variant.hasHarder}
                  onClick={() => onChangeLevel?.(variant.level + 1)}
                >
                  <span className="text-xs font-semibold">Harder</span>
                  {variant.nextHarder && (
                    <span className="line-clamp-1 text-[11px] font-normal text-muted-foreground">
                      {variant.nextHarder.variation}
                    </span>
                  )}
                </Button>
              </div>
            </div>
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}

export function LeaveSessionDialog({
  open,
  loggedSetsCount,
  onKeepTraining,
  onSaveAndPause,
  onDiscard,
}: {
  open: boolean;
  loggedSetsCount: number;
  onKeepTraining: () => void;
  onSaveAndPause: () => void;
  onDiscard: () => void;
}) {
  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onKeepTraining();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {loggedSetsCount > 0 ? "Cancel workout?" : "Exit workout?"}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {loggedSetsCount > 0
              ? `You have ${loggedSetsCount} logged set${loggedSetsCount === 1 ? "" : "s"}. Save & pause to resume later, or discard this session.`
              : "No sets logged yet. Keep training or exit back to Train."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="flex-col gap-2 sm:flex-col">
          <AlertDialogAction
            className="min-h-11 w-full rounded-xl px-4 font-semibold"
            onClick={onKeepTraining}
          >
            Keep training
          </AlertDialogAction>
          {loggedSetsCount > 0 && (
            <Button
              type="button"
              variant="secondary"
              className="min-h-11 w-full rounded-xl px-4 font-medium"
              onClick={onSaveAndPause}
            >
              Save &amp; pause
            </Button>
          )}
          <AlertDialogCancel
            variant={loggedSetsCount > 0 ? "destructive" : "outline"}
            className="min-h-11 w-full rounded-xl px-4 font-medium"
            onClick={onDiscard}
          >
            {loggedSetsCount > 0 ? "Discard session" : "Exit to Train"}
          </AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function SwitchSessionDialog({
  open,
  currentLabel,
  nextLabel,
  loggedSetsCount,
  onKeepCurrent,
  onConfirmSwitch,
}: {
  open: boolean;
  currentLabel: string;
  nextLabel: string;
  loggedSetsCount: number;
  onKeepCurrent: () => void;
  onConfirmSwitch: () => void;
}) {
  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onKeepCurrent();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Switch to {nextLabel}?</AlertDialogTitle>
          <AlertDialogDescription>
            {loggedSetsCount > 0
              ? `${currentLabel} is active with ${loggedSetsCount} logged set${loggedSetsCount === 1 ? "" : "s"}. Starting ${nextLabel} will discard your unsaved sets.`
              : `${currentLabel} is already in progress. Starting ${nextLabel} will reset the current workout timer.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="min-h-11 h-auto rounded-xl px-4 py-2.5 font-medium whitespace-normal">
            Resume {currentLabel}
          </AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            className="min-h-11 h-auto rounded-xl px-4 py-2.5 font-medium whitespace-normal"
            onClick={onConfirmSwitch}
          >
            Discard &amp; start {nextLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function StaleSessionDialog({
  open,
  workoutLabel,
  loggedSetsCount,
  hoursAgo,
  onResume,
  onDiscard,
}: {
  open: boolean;
  workoutLabel: string;
  loggedSetsCount: number;
  hoursAgo: number;
  onResume: () => void;
  onDiscard: () => void;
}) {
  return (
    <AlertDialog open={open}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Resume unfinished workout?</AlertDialogTitle>
          <AlertDialogDescription>
            Your last logged set in {workoutLabel} ({loggedSetsCount} set
            {loggedSetsCount === 1 ? "" : "s"}) was about {hoursAgo} hour{hoursAgo === 1 ? "" : "s"}{" "}
            ago. Resume where you left off or discard it.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel
            variant="destructive"
            className="min-h-11 rounded-xl px-4 font-medium"
            onClick={onDiscard}
          >
            Discard session
          </AlertDialogCancel>
          <AlertDialogAction className="min-h-11 rounded-xl px-4 font-semibold" onClick={onResume}>
            Resume workout
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function HistoryDetailDialog({
  open,
  entry,
  onClose,
  onDelete,
}: {
  open: boolean;
  entry: LogEntry | null | undefined;
  onClose: () => void;
  onDelete?: (entry: LogEntry) => void;
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setConfirmDelete(false);
  }, [entry?.id, open]);

  if (!entry) return null;

  const dateLabel = new Date(entry.d).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const metrics = [
    {
      label: "Duration",
      value: entry.dur ? formatElapsedTime(Math.round(entry.dur / 1000)) : "—",
    },
    { label: "Sets", value: String(entry.sets || 0) },
    { label: "Reps / sec", value: String(entry.reps || 0) },
  ];

  return (
    <Drawer
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      showSwipeHandle
    >
      <DrawerContent className="max-h-[88dvh] rounded-t-3xl">
        <DrawerHeader className="flex-row items-center justify-between gap-3 px-5 pt-2 pb-3 group-data-[swipe-axis=y]/drawer-popup:text-left">
          <div className="min-w-0 flex-1 text-left">
            <DrawerTitle className="truncate text-base font-semibold text-foreground">
              {formatLogEntryTitle(entry)}
            </DrawerTitle>
            <p className="truncate text-xs text-muted-foreground">{dateLabel}</p>
          </div>
          <Button
            type="button"
            size="icon"
            variant="outline"
            className="h-11 w-11 shrink-0 rounded-xl"
            aria-label="Close workout details"
            onClick={onClose}
          >
            <Icon name="close" size={16} />
          </Button>
        </DrawerHeader>
        <div className="flex flex-col gap-4 overflow-y-auto px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]">
          <Card className="rounded-2xl border bg-card py-0 gap-0">
            <div
              className="grid grid-cols-[1fr_auto_1fr_auto_1fr] items-stretch"
              aria-label="Workout metrics"
            >
              {metrics.map((item, index) => (
                <Fragment key={item.label}>
                  {index > 0 && <Separator orientation="vertical" />}
                  <div className="flex flex-col gap-0.5 px-3.5 py-3">
                    <span className="text-[11px] font-medium text-muted-foreground">
                      {item.label}
                    </span>
                    <strong className="text-sm font-semibold text-foreground tabular-nums">
                      {item.value}
                    </strong>
                  </div>
                </Fragment>
              ))}
            </div>
          </Card>

          <div className="flex flex-col gap-2">
            <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Exercises performed
            </h3>
            <div className="mobile-history-exercise-list">
              {(entry.exercises || []).map((id) => {
                const ex = EXERCISES.find((item) => item.id === id);
                const logged = entry.exerciseSets?.[id] || [];
                const loggedWeights = entry.exerciseSetWeights?.[id] || [];
                const timed = isTimedExercise(ex);
                const effort = entry.effort?.[id];
                return (
                  <div className="mobile-history-exercise-item" key={id}>
                    <div>
                      <strong>{ex?.name || id}</strong>
                      <small>
                        {logged.length
                          ? logged
                              .map((v, idx) => {
                                const w = loggedWeights[idx];
                                const repText = `${v}${timed ? "s" : ""}`;
                                return w && w > 0 ? `${repText}×${w}` : repText;
                              })
                              .join(" · ")
                          : "Logged"}
                      </small>
                    </div>
                    {effort && <span className="chip">{effort}</span>}
                  </div>
                );
              })}
            </div>
          </div>

          {Array.isArray(entry.muscles) && entry.muscles.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Muscles trained
              </h3>
              <p className="text-sm text-foreground">{entry.muscles.join(" · ")}</p>
            </div>
          )}

          {onDelete && (
            <div className="pt-1">
              {confirmDelete ? (
                <div className="grid grid-cols-2 gap-2.5">
                  <Button
                    type="button"
                    variant="secondary"
                    className="min-h-11 rounded-xl px-4 font-medium"
                    onClick={() => setConfirmDelete(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    className="min-h-11 rounded-xl px-4 font-medium"
                    onClick={() => {
                      onDelete(entry);
                      onClose();
                    }}
                  >
                    Delete entry
                  </Button>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  className="min-h-11 w-full rounded-xl px-4 font-medium text-destructive hover:text-destructive"
                  onClick={() => setConfirmDelete(true)}
                >
                  Delete workout entry
                </Button>
              )}
            </div>
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
