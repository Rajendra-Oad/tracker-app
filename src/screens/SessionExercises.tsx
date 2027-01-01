import { useEffect, useState } from "react";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { Icon, IconSwap } from "../components/ui/Icon";
import { WARMUPS } from "../data/training";
import { BODY_PARTS, formatElapsedTime } from "../features/dashboard/utils/dashboardUtils";
import { useRubberBand } from "../hooks/useRubberBand";
import type { ResolvedExercise, WarmupSession } from "../types";

export function SessionExercises({
  title,
  subtitle,
  exercises,
  sets,
  warmup,
  warmupOpen,
  onWarmupOpenChange,
  onChangeWarmup,
  onBack,
  onOpenExercise,
  onFinish,
}: {
  title: string;
  subtitle: string;
  exercises: ResolvedExercise[];
  sets: Record<string, number>;
  warmup: WarmupSession;
  warmupOpen: boolean;
  onWarmupOpenChange: (open: boolean) => void;
  onChangeWarmup: (updater: WarmupSession | ((prev: WarmupSession) => WarmupSession)) => void;
  onBack: (source?: HTMLElement) => void;
  onOpenExercise: (exerciseId: string, source?: HTMLElement) => void;
  onFinish: () => void;
}) {
  const tone = BODY_PARTS.find((part) => part.name === title)?.name.toLowerCase();
  const [warmupRunning, setWarmupRunning] = useState(false);
  const warmupDone = warmup?.done || {};
  const warmupSeconds = typeof warmup?.seconds === "number" ? warmup.seconds : 150;
  const warmupSkipped = Boolean(warmup?.skipped);
  const warmupCount = WARMUPS.filter((_, index) => warmupDone[index]).length;
  const loggedSetsCount = Object.values(sets || {}).filter((val) => Number(val) > 0).length;
  const isExerciseComplete = (exercise: ResolvedExercise) => {
    const count = exercise.setsCount || 3;
    return Array.from({ length: count }, (_, idx) => idx).every((idx) =>
      Boolean(sets?.[`${exercise.id}-${idx}`]),
    );
  };
  const nextExercise = exercises.find((exercise) => !isExerciseComplete(exercise)) || null;

  useEffect(() => {
    if (!warmupRunning) return undefined;
    const id = window.setInterval(() => {
      onChangeWarmup((current) => {
        const prevSeconds = typeof current?.seconds === "number" ? current.seconds : 150;
        if (prevSeconds <= 1) {
          setWarmupRunning(false);
          return { ...current, seconds: 0 };
        }
        return { ...current, seconds: prevSeconds - 1 };
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [warmupRunning, onChangeWarmup]);

  const warmupFinished = warmupSkipped || warmupSeconds === 0 || warmupCount === WARMUPS.length;
  const warmupSubtitle = warmupSkipped
    ? "Skipped"
    : warmupSeconds === 0 || warmupCount === WARMUPS.length
      ? "Complete"
      : `${formatElapsedTime(warmupSeconds)} · ${warmupCount}/${WARMUPS.length} steps`;

  const rubberRef = useRubberBand<HTMLElement>();

  return (
    <main ref={rubberRef} className="mobile-flow-shell rubber-section">
      <header className="mobile-flow-header">
        <Button
          type="button"
          size="icon"
          variant="outline"
          className="h-11 w-11 rounded-xl"
          aria-label="Back to Train"
          onClick={(event) => onBack(event.currentTarget)}
        >
          <Icon name="left" size={18} />
        </Button>
        <div>
          <span>{subtitle}</span>
          <h1>{title}</h1>
        </div>
      </header>
      <Card
        className={`mobile-warmup-card rounded-2xl border bg-card ${warmupFinished ? "done" : ""}`}
        aria-label="Warm-up checklist"
      >
        <div className="mobile-warmup-head">
          <button
            type="button"
            className="mobile-warmup-toggle"
            aria-expanded={warmupOpen}
            onClick={() => onWarmupOpenChange(!warmupOpen)}
          >
            <div>
              <strong>Warm-up</strong>
              <span>{warmupSubtitle}</span>
            </div>
            <IconSwap active={warmupOpen} on="up" off="down" size={16} />
          </button>
          <div className="flex items-center gap-1.5">
            {!warmupSkipped && warmupSeconds > 0 && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-11 px-3 rounded-xl text-xs font-medium"
                onClick={() => setWarmupRunning((value) => !value)}
              >
                {warmupRunning ? "Pause" : "Timer"}
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-11 px-3 rounded-xl text-xs font-medium"
              onClick={() => {
                if (warmupSkipped || warmupSeconds === 0) {
                  setWarmupRunning(false);
                  onChangeWarmup((current) => ({ ...current, skipped: false, seconds: 150 }));
                } else {
                  setWarmupRunning(false);
                  onChangeWarmup((current) => ({ ...current, skipped: true }));
                  onWarmupOpenChange(false);
                }
              }}
            >
              {warmupSkipped || warmupSeconds === 0 ? "Reset" : "Skip"}
            </Button>
          </div>
        </div>
        {warmupOpen && (
          <div className="mobile-warmup-steps">
            {WARMUPS.map((item, index) => {
              const checked = !!warmupDone[index];
              return (
                <button
                  type="button"
                  key={item}
                  className={`mobile-warmup-step ${checked ? "done" : ""}`}
                  aria-pressed={checked}
                  onClick={() =>
                    onChangeWarmup((current) => ({
                      ...current,
                      done: { ...(current?.done || {}), [index]: !current?.done?.[index] },
                    }))
                  }
                >
                  <i>{checked ? <Icon name="check" size={14} weight="Bold" /> : index + 1}</i>
                  <span>{item}</span>
                </button>
              );
            })}
          </div>
        )}
      </Card>
      <div className="mobile-exercise-list" aria-label={`${title} exercises`}>
        {exercises.length ? (
          exercises.map((exercise) => {
            const totalSets = exercise.setsCount || 3;
            const doneCount = Array.from({ length: totalSets }, (_, idx) => idx).filter(
              (idx) => sets?.[`${exercise.id}-${idx}`],
            ).length;
            return (
              <button
                type="button"
                className={`mobile-exercise-item ${doneCount === totalSets ? "completed" : ""}`}
                data-origin={exercise.id}
                data-origin-id={`session-exercise-${exercise.id}`}
                key={exercise.id}
                onClick={(event) => onOpenExercise(exercise.id, event.currentTarget)}
              >
                <span>
                  <strong>
                    {tone && <i aria-hidden="true" data-tone={tone} />}
                    {exercise.name}
                  </strong>
                  <small>
                    {exercise.variation} · {exercise.target}
                    {doneCount ? ` · ${doneCount}/${totalSets} sets` : ""}
                  </small>
                </span>
                <Icon
                  name={doneCount === totalSets ? "check" : "right"}
                  size={18}
                  weight={doneCount === totalSets ? "Bold" : "Linear"}
                />
              </button>
            );
          })
        ) : (
          <p className="mobile-flow-copy">No exercises in your plan yet.</p>
        )}
      </div>
      <div className="mobile-flow-footer flex flex-col gap-2">
        {loggedSetsCount === 0 ? (
          exercises.length > 0 ? (
            <>
              <Button
                type="button"
                className="w-full h-12 rounded-xl font-semibold"
                data-origin-id="session-start"
                onClick={(event) => onOpenExercise(exercises[0].id, event.currentTarget)}
              >
                Start workout →
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="h-10 px-5 rounded-xl font-medium w-full"
                onClick={onFinish}
              >
                Cancel workout
              </Button>
            </>
          ) : (
            <Button
              type="button"
              className="w-full h-12 rounded-xl font-semibold"
              onClick={onFinish}
            >
              Cancel workout
            </Button>
          )
        ) : nextExercise ? (
          <>
            <Button
              type="button"
              className="w-full h-12 rounded-xl font-semibold"
              data-origin-id="session-continue"
              onClick={(event) => onOpenExercise(nextExercise.id, event.currentTarget)}
            >
              Continue: {nextExercise.name} →
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="h-10 px-5 rounded-xl font-medium w-full"
              onClick={onFinish}
            >
              Finish workout ({loggedSetsCount} set{loggedSetsCount === 1 ? "" : "s"})
            </Button>
          </>
        ) : (
          <Button type="button" className="w-full h-12 rounded-xl font-semibold" onClick={onFinish}>
            Finish workout ({loggedSetsCount} set{loggedSetsCount === 1 ? "" : "s"})
          </Button>
        )}
      </div>
    </main>
  );
}
