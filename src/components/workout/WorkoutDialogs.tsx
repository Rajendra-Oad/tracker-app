import { useEffect, useRef, useState } from "react";
import { Icon } from "../ui/Icon";
import { EXERCISES } from "../../data/training";
import { formatLogEntryTitle } from "../../app/appState";
import { formatElapsedTime, isTimedExercise } from "../../features/dashboard/utils/dashboardUtils";
import type { ExerciseVariantInfo, LogEntry, ResolvedExercise } from "../../types";

export function FullCueDialog({
  open,
  exercise,
  variant,
  onClose,
  onChangeLevel,
}: {
  open: boolean;
  exercise: ResolvedExercise | null | undefined;
  variant?: ExerciseVariantInfo | null;
  onClose: () => void;
  onChangeLevel?: (nextLevel: number) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  if (!open || !exercise) return null;

  return (
    <dialog
      className="mobile-profile-dialog mobile-cue-dialog"
      ref={dialogRef}
      aria-labelledby="full-cue-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="mobile-profile-sheet-top">
        <div className="mobile-profile-heading">
          <span className="mobile-dialog-mark" aria-hidden="true">
            <Icon name="info" size={18} />
          </span>
          <div className="mobile-profile-title-group">
            <h2 id="full-cue-title">{exercise.name}</h2>
            <span>
              {exercise.variation} · Target {exercise.target}
            </span>
          </div>
          <button
            type="button"
            className="mobile-dialog-close"
            aria-label="Close form guide"
            onClick={onClose}
          >
            <Icon name="close" size={20} />
          </button>
        </div>
      </div>
      <div className="mobile-profile-sheet-body">
        <p className="mobile-cue-description">{exercise.description}</p>
        {Array.isArray(exercise.technique) && exercise.technique.length > 0 && (
          <div className="mobile-cue-section">
            <h3>How to do it</h3>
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
          <div className="mobile-cue-section">
            <h3>Muscles worked</h3>
            <p className="mobile-plan-muscles-line">{exercise.muscles.join(" · ")}</p>
          </div>
        )}
        {variant && (variant.hasEasier || variant.hasHarder) && (
          <div className="mobile-cue-section">
            <h3>Change difficulty</h3>
            <div className="mobile-level-swap">
              <button
                type="button"
                className="secondary"
                disabled={!variant.hasEasier}
                onClick={() => onChangeLevel?.(variant.level - 1)}
              >
                Easier{variant.nextEasier ? ` (${variant.nextEasier.variation})` : ""}
              </button>
              <button
                type="button"
                className="secondary"
                disabled={!variant.hasHarder}
                onClick={() => onChangeLevel?.(variant.level + 1)}
              >
                Harder{variant.nextHarder ? ` (${variant.nextHarder.variation})` : ""}
              </button>
            </div>
          </div>
        )}
      </div>
    </dialog>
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
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      className="mobile-profile-dialog mobile-logout-dialog"
      ref={dialogRef}
      aria-labelledby="leave-session-title"
      onCancel={(event) => {
        event.preventDefault();
        onKeepTraining();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onKeepTraining();
      }}
    >
      <div className="mobile-profile-card mobile-logout-confirm">
        <span className="mobile-dialog-mark mobile-dialog-mark-danger" aria-hidden="true">
          !
        </span>
        <h2 id="leave-session-title">
          {loggedSetsCount > 0 ? "Leave session in progress?" : "Workout options"}
        </h2>
        <p>
          {loggedSetsCount > 0
            ? `You have ${loggedSetsCount} logged set${loggedSetsCount === 1 ? "" : "s"}. Pause to resume later, or discard this session.`
            : "No sets logged yet. Keep training or exit back to Train."}
        </p>
        <button type="button" className="primary full" onClick={onKeepTraining}>
          Keep training
        </button>
        {loggedSetsCount > 0 && (
          <button type="button" className="secondary full" onClick={onSaveAndPause}>
            Save &amp; pause
          </button>
        )}
        <button
          type="button"
          className={loggedSetsCount > 0 ? "mobile-logout-text" : "secondary full"}
          onClick={onDiscard}
        >
          {loggedSetsCount > 0 ? "Discard session" : "Exit to Train"}
        </button>
      </div>
    </dialog>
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
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      className="mobile-profile-dialog mobile-logout-dialog"
      ref={dialogRef}
      aria-labelledby="switch-session-title"
      onCancel={(event) => {
        event.preventDefault();
        onKeepCurrent();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onKeepCurrent();
      }}
    >
      <div className="mobile-profile-card mobile-logout-confirm">
        <span className="mobile-dialog-mark mobile-dialog-mark-danger" aria-hidden="true">
          !
        </span>
        <h2 id="switch-session-title">Switch to {nextLabel}?</h2>
        <p>
          {loggedSetsCount > 0
            ? `${currentLabel} is active with ${loggedSetsCount} logged set${loggedSetsCount === 1 ? "" : "s"}. Starting ${nextLabel} will discard your unsaved sets.`
            : `${currentLabel} is already in progress. Starting ${nextLabel} will reset the current workout timer.`}
        </p>
        <button type="button" className="primary full" onClick={onKeepCurrent}>
          Resume {currentLabel}
        </button>
        <button type="button" className="mobile-danger-button full" onClick={onConfirmSwitch}>
          Discard &amp; start {nextLabel}
        </button>
      </div>
    </dialog>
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
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      className="mobile-profile-dialog mobile-logout-dialog"
      ref={dialogRef}
      aria-labelledby="stale-session-title"
      onCancel={(event) => event.preventDefault()}
    >
      <div className="mobile-profile-card mobile-logout-confirm">
        <span className="mobile-dialog-mark mobile-dialog-mark-danger" aria-hidden="true">
          !
        </span>
        <h2 id="stale-session-title">Resume unfinished workout?</h2>
        <p>
          Your last logged set in {workoutLabel} ({loggedSetsCount} set
          {loggedSetsCount === 1 ? "" : "s"}) was about {hoursAgo} hour{hoursAgo === 1 ? "" : "s"}{" "}
          ago. Resume where you left off or discard it.
        </p>
        <button type="button" className="primary full" onClick={onResume}>
          Resume workout
        </button>
        <button type="button" className="mobile-danger-button full" onClick={onDiscard}>
          Discard session
        </button>
      </div>
    </dialog>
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
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setConfirmDelete(false);
  }, [entry?.id, open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, [open]);

  if (!open || !entry) return null;

  const dateLabel = new Date(entry.d).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  return (
    <dialog
      className="mobile-profile-dialog mobile-cue-dialog"
      ref={dialogRef}
      aria-labelledby="history-detail-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="mobile-profile-sheet-top">
        <div className="mobile-picker-heading">
          <div>
            <h2 id="history-detail-title">{formatLogEntryTitle(entry)}</h2>
            <span>{dateLabel}</span>
          </div>
          <button
            type="button"
            className="mobile-dialog-close"
            aria-label="Close workout details"
            onClick={onClose}
          >
            <Icon name="close" size={20} />
          </button>
        </div>
      </div>
      <div className="mobile-profile-sheet-body">
        <div className="mobile-profile-stats" aria-label="Workout metrics">
          <article className="mobile-profile-stat">
            <span>Duration</span>
            <b>{entry.dur ? formatElapsedTime(Math.round(entry.dur / 1000)) : "—"}</b>
          </article>
          <article className="mobile-profile-stat">
            <span>Sets</span>
            <b>{entry.sets || 0}</b>
          </article>
          <article className="mobile-profile-stat">
            <span>Reps / sec</span>
            <b>{entry.reps || 0}</b>
          </article>
        </div>
        <div className="mobile-cue-section">
          <h3>Exercises performed</h3>
          <div className="mobile-history-exercise-list">
            {(entry.exercises || []).map((id) => {
              const ex = EXERCISES.find((item) => item.id === id);
              const logged = entry.exerciseSets?.[id] || [];
              const timed = isTimedExercise(ex);
              const effort = entry.effort?.[id];
              return (
                <div className="mobile-history-exercise-item" key={id}>
                  <div>
                    <strong>{ex?.name || id}</strong>
                    <small>
                      {logged.length
                        ? logged.map((v) => `${v}${timed ? "s" : ""}`).join(" · ")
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
          <div className="mobile-cue-section">
            <h3>Muscles trained</h3>
            <p className="mobile-plan-muscles-line">{entry.muscles.join(" · ")}</p>
          </div>
        )}
        {onDelete && (
          <div className="mobile-cue-section">
            {confirmDelete ? (
              <div className="mobile-level-swap">
                <button type="button" className="secondary" onClick={() => setConfirmDelete(false)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="mobile-danger-button"
                  onClick={() => {
                    onDelete(entry);
                    onClose();
                  }}
                >
                  Delete entry
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="mobile-logout-text"
                onClick={() => setConfirmDelete(true)}
              >
                Delete workout entry
              </button>
            )}
          </div>
        )}
      </div>
    </dialog>
  );
}
