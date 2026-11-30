import { useState } from "react";
import { Icon } from "../components/ui/Icon";
import {
  formatElapsedTime,
  LEVEL_NAMES,
  TRACK_LEVELS,
} from "../features/dashboard/utils/dashboardUtils";
import type { Level, WorkoutSummaryData } from "../types";

export function WorkoutSummary({
  summary,
  currentTrack,
  onUpgradeTrack,
  onApplyExerciseProgression,
  onDone,
  onViewProgress,
}: {
  summary: WorkoutSummaryData;
  currentTrack: Level;
  onUpgradeTrack: (nextTrack: Level) => void;
  onApplyExerciseProgression: (exerciseId: string, nextLevel: number) => void;
  onDone: () => void;
  onViewProgress: () => void;
}) {
  const trackIndex = TRACK_LEVELS.indexOf(currentTrack);
  const nextTrack =
    trackIndex >= 0 && trackIndex < TRACK_LEVELS.length - 1 ? TRACK_LEVELS[trackIndex + 1] : null;
  const [upgradedTrack, setUpgradedTrack] = useState<Level | null>(null);
  const [acceptedSuggestions, setAcceptedSuggestions] = useState<Record<string, boolean>>({});

  const formatPrSummary = (rawPr: string) => {
    const parts = String(rawPr).split(": ");
    if (parts.length < 2) return { name: rawPr, value: "" };
    const [name, rest] = parts;
    return { name, value: rest.replace(/\s*reps$/i, "") };
  };

  return (
    <main className="mobile-flow-shell mobile-summary-shell">
      <div className="mobile-summary-content">
        <header className="mobile-summary-hero">
          <span className="mobile-summary-badge" aria-hidden="true">
            <Icon name="check" size={20} weight="Bold" />
          </span>
          <span className="mobile-summary-eyebrow">
            {summary.workoutLabel || `Session ${summary.sessionNumber}`} complete
          </span>
          <h1>Nice work!</h1>
          <span className="mobile-summary-streak-pill">
            {summary.streak > 0 ? `${summary.streak}-week streak` : "1-week streak"}
          </span>
        </header>

        <section className="mobile-summary-stats-strip" aria-label="Session summary">
          <div>
            <span>Sets</span>
            <b>{summary.sets}</b>
          </div>
          <div>
            <span>Reps</span>
            <b>{summary.reps}</b>
          </div>
          <div>
            <span>Time</span>
            <b>{summary.durationSeconds ? formatElapsedTime(summary.durationSeconds) : "00:00"}</b>
          </div>
        </section>

        {summary.progressionSuggestions?.length > 0 && (
          <section
            className="card mobile-summary-card mobile-summary-level-card"
            aria-label="Ready to level up"
          >
            {summary.progressionSuggestions.map((item) => {
              const applied = acceptedSuggestions[item.exerciseId];
              return (
                <div className="mobile-summary-level-row" key={item.exerciseId}>
                  <div>
                    <span>Ready to level up</span>
                    <strong>
                      {item.name} · {item.nextVariation} ({item.nextTarget})
                    </strong>
                  </div>
                  <button
                    type="button"
                    className={`mobile-summary-accept-pill ${applied ? "applied" : ""}`}
                    disabled={applied}
                    onClick={() => {
                      onApplyExerciseProgression(item.exerciseId, item.nextLevel);
                      setAcceptedSuggestions((prev) => ({ ...prev, [item.exerciseId]: true }));
                    }}
                  >
                    {applied ? "Updated" : "Accept"}
                  </button>
                </div>
              );
            })}
          </section>
        )}

        {(upgradedTrack || (summary.canAdvance && nextTrack)) && (
          <section
            className="card mobile-summary-card mobile-summary-level-card"
            aria-label="Track upgrade"
          >
            <div className="mobile-summary-level-row">
              <div>
                <span>Track upgrade ready</span>
                <strong>
                  {upgradedTrack
                    ? `Upgraded to ${LEVEL_NAMES[upgradedTrack]}`
                    : `${LEVEL_NAMES[currentTrack]} to ${nextTrack ? LEVEL_NAMES[nextTrack] : ""}`}
                </strong>
              </div>
              {upgradedTrack ? (
                <span className="mobile-summary-accept-pill applied">Updated</span>
              ) : (
                nextTrack && (
                  <button
                    type="button"
                    className="mobile-summary-accept-pill"
                    onClick={() => {
                      onUpgradeTrack(nextTrack);
                      setUpgradedTrack(nextTrack);
                    }}
                  >
                    Accept
                  </button>
                )
              )}
            </div>
          </section>
        )}

        {summary.prs?.length > 0 && (
          <section className="card mobile-summary-card">
            <div className="mobile-section-heading">
              <h2>New PRs</h2>
            </div>
            <div className="mobile-summary-pr-grid">
              {summary.prs.map((pr) => {
                const { name, value } = formatPrSummary(pr);
                return (
                  <div className="mobile-summary-pr-item" key={pr}>
                    <span>
                      {name}
                      {value ? ` · ${value}` : ""}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {summary.muscles.length > 0 && (
          <section className="card mobile-summary-card">
            <div className="mobile-section-heading">
              <h2>Muscles trained</h2>
            </div>
            <div className="mobile-summary-muscle-tags">
              {summary.muscles.map((muscle) => (
                <span key={muscle}>{muscle}</span>
              ))}
            </div>
          </section>
        )}
      </div>

      <footer className="mobile-summary-dock">
        <button type="button" className="primary full mobile-summary-done" onClick={onDone}>
          Done
        </button>
        <button type="button" className="mobile-summary-progress-link" onClick={onViewProgress}>
          View progress
        </button>
      </footer>
    </main>
  );
}
