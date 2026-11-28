import { useEffect, useRef } from "react";
import { Icon } from "../ui/Icon";

export function FullCueDialog({ open, exercise, variant, onClose, onChangeLevel }) {
  const dialogRef = useRef(null);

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
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="mobile-profile-sheet-top">
        <div className="mobile-picker-heading">
          <div>
            <h2 id="full-cue-title">{exercise.name}</h2>
            <span>{exercise.variation} · Target {exercise.target}</span>
          </div>
          <button type="button" className="mobile-dialog-close" aria-label="Close form cue" onClick={onClose}>
            <Icon name="close" size={18} />
          </button>
        </div>
      </div>
      <div className="mobile-profile-sheet-body">
        <p className="mobile-cue-description">{exercise.description}</p>
        {Array.isArray(exercise.technique) && exercise.technique.length > 0 && (
          <div className="mobile-cue-section">
            <h3>Form checklist</h3>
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
            <h3>Adjust variation</h3>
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

export function LeaveSessionDialog({ open, loggedSetsCount, onKeepTraining, onSaveAndPause, onDiscard }) {
  const dialogRef = useRef(null);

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
      onCancel={(event) => { event.preventDefault(); onKeepTraining(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onKeepTraining(); }}
    >
      <div className="mobile-profile-card mobile-logout-confirm">
        <span className="mobile-dialog-mark mobile-dialog-mark-danger" aria-hidden="true">!</span>
        <h2 id="leave-session-title">Leave session in progress?</h2>
        <p>
          {loggedSetsCount > 0
            ? `You have ${loggedSetsCount} logged set${loggedSetsCount === 1 ? "" : "s"}. Pause to resume later, or discard this session.`
            : "Your session timer is running. Pause to resume later, or discard this session."}
        </p>
        <button type="button" className="primary full" onClick={onKeepTraining}>Keep training</button>
        <button type="button" className="secondary full" onClick={onSaveAndPause}>Save &amp; pause</button>
        <button type="button" className="mobile-logout-text" onClick={onDiscard}>Discard session</button>
      </div>
    </dialog>
  );
}
