import { useEffect, useRef, useState } from "react";
import { Icon } from "../components/ui/Icon";
import { EXERCISES } from "../data/training";
import {
  BODY_PARTS,
  isTimedExercise,
  matchesBodyPart,
} from "../features/dashboard/utils/dashboardUtils";
import { useBottomSheetDrag } from "../hooks/useBottomSheetDrag";
import type { Exercise } from "../types";

const PICKER_FILTERS = ["All", ...BODY_PARTS.map((part) => part.name)];

export function ExercisePickerDialog({
  open,
  sessionNumber,
  planIds,
  onClose,
  onAddExercise,
}: {
  open: boolean;
  sessionNumber: number;
  planIds: string[];
  onClose: () => void;
  onAddExercise: (exercise: Exercise) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [query, setQuery] = useState("");
  const [muscleFilter, setMuscleFilter] = useState("All");
  const handleCloseRef = useRef<(() => void) | null>(null);
  const sheet = useBottomSheetDrag(dialogRef, () => handleCloseRef.current?.());

  const handleClose = () => {
    setQuery("");
    setMuscleFilter("All");
    sheet.resetSheet();
    onClose();
  };
  useEffect(() => {
    handleCloseRef.current = handleClose;
  });

  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  if (!open) return null;

  const selectedSet = new Set(planIds);
  const activePart =
    muscleFilter === "All" ? null : BODY_PARTS.find((part) => part.name === muscleFilter);
  const normalizedQuery = query.trim().toLowerCase();
  const filteredExercises = EXERCISES.filter((exercise) => {
    if (activePart && !exercise.muscles.some((muscle) => matchesBodyPart(activePart, muscle))) {
      return false;
    }
    if (!normalizedQuery) return true;
    return (
      exercise.name.toLowerCase().includes(normalizedQuery) ||
      exercise.variation.toLowerCase().includes(normalizedQuery) ||
      exercise.muscles.some((muscle) => muscle.toLowerCase().includes(normalizedQuery))
    );
  });

  return (
    <dialog
      className={`mobile-profile-dialog mobile-picker-dialog ${sheet.expanded ? "expanded" : ""}`}
      ref={dialogRef}
      style={sheet.dragStyle || undefined}
      aria-labelledby="exercise-picker-title"
      onCancel={(event) => {
        event.preventDefault();
        handleClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) handleClose();
      }}
    >
      <div
        className="mobile-profile-sheet-top mobile-picker-top"
        onPointerDown={sheet.handleDragStart}
        onPointerMove={sheet.handleDragMove}
        onPointerUp={sheet.handleDragEnd}
        onPointerCancel={sheet.handleDragCancel}
      >
        <button
          type="button"
          className="mobile-sheet-handle-button"
          aria-label={
            sheet.expanded ? "Collapse exercise picker" : "Expand exercise picker to full screen"
          }
          onClick={sheet.toggleExpand}
        >
          <span className="mobile-sheet-handle" aria-hidden="true" />
        </button>
        <div className="mobile-picker-heading">
          <div>
            <h2 id="exercise-picker-title">Add exercise</h2>
            <span>
              Session {sessionNumber} · {planIds.length} in plan
            </span>
          </div>
          <button
            type="button"
            className="mobile-dialog-close"
            aria-label="Close exercise picker"
            onClick={handleClose}
          >
            <Icon name="close" size={20} />
          </button>
        </div>
        <label className="mobile-picker-search" aria-label="Search exercises">
          <Icon name="search" size={16} />
          <input
            type="search"
            value={query}
            placeholder="Search exercises or muscles..."
            onChange={(event) => setQuery(event.target.value)}
          />
          {query && (
            <button
              type="button"
              className="mobile-picker-clear"
              aria-label="Clear search"
              onClick={() => setQuery("")}
            >
              <Icon name="close" size={14} />
            </button>
          )}
        </label>
        <div className="mobile-picker-filters" role="group" aria-label="Filter by muscle group">
          {PICKER_FILTERS.map((filter) => (
            <button
              type="button"
              key={filter}
              aria-pressed={muscleFilter === filter}
              className={`mobile-picker-filter-pill ${muscleFilter === filter ? "on" : ""}`}
              onClick={() => setMuscleFilter(filter)}
            >
              {filter}
            </button>
          ))}
        </div>
      </div>
      <div className="mobile-profile-sheet-body mobile-picker-list">
        {filteredExercises.length ? (
          filteredExercises.map((exercise) => {
            const added = selectedSet.has(exercise.id);
            return (
              <div className={`mobile-picker-row ${added ? "added" : ""}`} key={exercise.id}>
                <div>
                  <strong>{exercise.name}</strong>
                  <small>
                    {exercise.variation} ·{" "}
                    {isTimedExercise(exercise) ? exercise.target : `${exercise.target} reps`}
                  </small>
                  <span>{exercise.muscles.slice(0, 3).join(" · ")}</span>
                </div>
                <button
                  type="button"
                  className={`mobile-picker-add-btn ${added ? "added" : ""}`}
                  aria-label={
                    added
                      ? `${exercise.name} already in Session ${sessionNumber}`
                      : `Add ${exercise.name} to Session ${sessionNumber}`
                  }
                  disabled={added}
                  onClick={() => {
                    onAddExercise(exercise);
                    handleClose();
                  }}
                >
                  <Icon
                    name={added ? "check" : "plus"}
                    size={16}
                    weight={added ? "Bold" : "Linear"}
                  />
                </button>
              </div>
            );
          })
        ) : (
          <p className="mobile-picker-empty">No exercises match &ldquo;{query.trim()}&rdquo;.</p>
        )}
      </div>
    </dialog>
  );
}
