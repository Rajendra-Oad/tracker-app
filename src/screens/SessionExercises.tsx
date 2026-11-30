import { useEffect, useState } from "react";
import { Icon } from "../components/ui/Icon";
import { WARMUPS } from "../data/training";
import { BODY_PARTS, formatElapsedTime } from "../features/dashboard/utils/dashboardUtils";
import type { ResolvedExercise, WarmupSession } from "../types";

export function SessionExercises({
  title,
  subtitle,
  exercises,
  sets,
  warmup,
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
  onChangeWarmup: (updater: WarmupSession | ((prev: WarmupSession) => WarmupSession)) => void;
  onBack: () => void;
  onOpenExercise: (exerciseId: string) => void;
  onFinish: () => void;
}) {
  const tone = BODY_PARTS.find((part) => part.name === title)?.name.toLowerCase();
  const [warmupOpen, setWarmupOpen] = useState(false);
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

  return (
    <main className="mobile-flow-shell">
      <header className="mobile-flow-header">
        <button
          type="button"
          className="mobile-back-button"
          aria-label="Back to Train"
          onClick={onBack}
        >
          <Icon name="left" size={20} />
        </button>
        <div>
          <span>{subtitle}</span>
          <h1>{title}</h1>
        </div>
      </header>
      <section
        className={`mobile-warmup-card ${warmupFinished ? "done" : ""}`}
        aria-label="Warm-up checklist"
      >
        <div className="mobile-warmup-head">
          <button
            type="button"
            className="mobile-warmup-toggle"
            aria-expanded={warmupOpen}
            onClick={() => setWarmupOpen((value) => !value)}
          >
            <div>
              <strong>Warm-up</strong>
              <span>{warmupSubtitle}</span>
            </div>
            <Icon name="down" size={16} />
          </button>
          <div className="mobile-warmup-actions">
            {!warmupSkipped && warmupSeconds > 0 && (
              <button type="button" onClick={() => setWarmupRunning((value) => !value)}>
                {warmupRunning ? "Pause" : "Timer"}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (warmupSkipped || warmupSeconds === 0) {
                  setWarmupRunning(false);
                  onChangeWarmup((current) => ({ ...current, skipped: false, seconds: 150 }));
                } else {
                  setWarmupRunning(false);
                  onChangeWarmup((current) => ({ ...current, skipped: true }));
                  setWarmupOpen(false);
                }
              }}
            >
              {warmupSkipped || warmupSeconds === 0 ? "Reset" : "Skip"}
            </button>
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
      </section>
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
                key={exercise.id}
                onClick={() => onOpenExercise(exercise.id)}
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
      <div className="mobile-flow-footer">
        {loggedSetsCount === 0 ? (
          exercises.length > 0 ? (
            <>
              <button
                type="button"
                className="primary full"
                onClick={() => onOpenExercise(exercises[0].id)}
              >
                Start workout →
              </button>
              <button type="button" className="mobile-flow-secondary-link" onClick={onFinish}>
                Cancel workout
              </button>
            </>
          ) : (
            <button type="button" className="primary full" onClick={onFinish}>
              Cancel workout
            </button>
          )
        ) : nextExercise ? (
          <>
            <button
              type="button"
              className="primary full"
              onClick={() => onOpenExercise(nextExercise.id)}
            >
              Continue: {nextExercise.name} →
            </button>
            <button type="button" className="mobile-flow-secondary-link" onClick={onFinish}>
              Finish workout ({loggedSetsCount} set{loggedSetsCount === 1 ? "" : "s"})
            </button>
          </>
        ) : (
          <button type="button" className="primary full" onClick={onFinish}>
            Finish workout ({loggedSetsCount} set{loggedSetsCount === 1 ? "" : "s"})
          </button>
        )}
      </div>
    </main>
  );
}
