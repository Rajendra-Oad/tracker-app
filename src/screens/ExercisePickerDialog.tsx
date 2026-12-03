import { useEffect, useRef, useState } from "react";
import { Button } from "../components/ui/button";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "../components/ui/drawer";
import { Icon } from "../components/ui/Icon";
import { Input } from "../components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "../components/ui/toggle-group";
import { EXERCISES } from "../data/training";
import {
  BODY_PARTS,
  isTimedExercise,
  matchesBodyPart,
} from "../features/dashboard/utils/dashboardUtils";
import { useDialogBackHistory } from "../hooks/useAppHistory";
import { CustomExerciseDialog } from "./CustomExerciseDialog";
import type { Exercise } from "../types";

const PICKER_FILTERS = ["All", ...BODY_PARTS.map((part) => part.name)];

export function ExercisePickerDialog({
  open,
  sessionNumber,
  planIds,
  customExercises = [],
  onClose,
  onAddExercise,
  onCreateCustomExercise,
}: {
  open: boolean;
  sessionNumber: number;
  planIds: string[];
  customExercises?: Exercise[];
  onClose: () => void;
  onAddExercise: (exercise: Exercise) => void;
  onCreateCustomExercise?: (exercise: Exercise) => void;
}) {
  const [query, setQuery] = useState("");
  const [muscleFilter, setMuscleFilter] = useState("All");
  const [customOpen, setCustomOpen] = useState(false);
  const handleCloseRef = useRef<(() => void) | null>(null);

  const handleClose = () => {
    setQuery("");
    setMuscleFilter("All");
    onClose();
  };
  useEffect(() => {
    handleCloseRef.current = handleClose;
  });

  useDialogBackHistory(open, () => handleCloseRef.current?.());

  const selectedSet = new Set(planIds);
  const activePart =
    muscleFilter === "All" ? null : BODY_PARTS.find((part) => part.name === muscleFilter);
  const normalizedQuery = query.trim().toLowerCase();
  const catalog = customExercises.length ? [...customExercises, ...EXERCISES] : EXERCISES;
  const filteredExercises = catalog.filter((exercise) => {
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
    <Drawer
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) handleClose();
      }}
      showSwipeHandle
    >
      <DrawerContent className="max-h-[88dvh] rounded-t-3xl">
        <DrawerHeader className="flex-row items-center justify-between gap-3 px-5 pt-2 pb-2 text-left">
          <div className="min-w-0 flex-1">
            <DrawerTitle className="text-base font-semibold text-foreground">
              Add exercise
            </DrawerTitle>
            <p className="text-xs text-muted-foreground">
              Session {sessionNumber} · {planIds.length} in plan
            </p>
          </div>
          <Button
            type="button"
            size="icon"
            variant="outline"
            className="h-11 w-11 rounded-xl"
            aria-label="Close exercise picker"
            onClick={handleClose}
          >
            <Icon name="close" size={16} />
          </Button>
        </DrawerHeader>

        <div className="flex flex-col gap-3 px-5 pb-3">
          <div className="relative flex items-center" aria-label="Search exercises">
            <span className="pointer-events-none absolute left-3.5 flex items-center text-muted-foreground">
              <Icon name="search" size={16} />
            </span>
            <Input
              type="search"
              className="h-11 rounded-xl pl-10 pr-9"
              value={query}
              placeholder="Search exercises or muscles..."
              onChange={(event) => setQuery(event.target.value)}
            />
            {query && (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="absolute right-1.5 h-11 w-11 rounded-lg"
                aria-label="Clear search"
                onClick={() => setQuery("")}
              >
                <Icon name="close" size={14} />
              </Button>
            )}
          </div>

          <ToggleGroup
            type="single"
            variant="outline"
            value={muscleFilter}
            onValueChange={(value) => {
              if (value) setMuscleFilter(value);
            }}
            aria-label="Filter by muscle group"
            className="flex flex-wrap gap-1.5 bg-transparent p-0"
          >
            {PICKER_FILTERS.map((filter) => (
              <ToggleGroupItem
                key={filter}
                value={filter}
                variant="outline"
                className="h-11 rounded-xl px-3 text-xs font-medium"
              >
                {filter}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>

        <div className="flex flex-col gap-2 overflow-y-auto px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]">
          {onCreateCustomExercise && (
            <Button
              type="button"
              variant="outline"
              className="h-11 w-full shrink-0 justify-center gap-2 rounded-xl text-xs font-semibold"
              onClick={() => setCustomOpen(true)}
            >
              <Icon name="plus" size={14} />
              <span>Create custom exercise</span>
            </Button>
          )}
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
                  <Button
                    type="button"
                    size="icon"
                    variant={added ? "secondary" : "outline"}
                    className="h-11 w-11 shrink-0 rounded-xl"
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
                  </Button>
                </div>
              );
            })
          ) : (
            <p className="mobile-picker-empty">No exercises match &ldquo;{query.trim()}&rdquo;.</p>
          )}
        </div>
      </DrawerContent>
      {onCreateCustomExercise && (
        <CustomExerciseDialog
          open={customOpen}
          onClose={() => setCustomOpen(false)}
          onSave={(exercise) => {
            onCreateCustomExercise(exercise);
            onAddExercise(exercise);
            handleClose();
          }}
        />
      )}
    </Drawer>
  );
}
