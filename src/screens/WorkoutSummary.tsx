import { useState } from "react";
import NumberFlow from "@number-flow/react";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { Icon } from "../components/ui/Icon";
import { Separator } from "../components/ui/separator";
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

        <Card className="rounded-2xl border bg-card py-0 gap-0" aria-label="Session summary">
          <div className="grid grid-cols-[1fr_auto_1fr_auto_1fr] items-stretch">
            <div className="flex flex-col items-center gap-0.5 px-3 py-3.5 text-center">
              <span className="text-xs text-muted-foreground">Sets</span>
              <b className="text-lg font-bold tabular-nums text-foreground">
                <NumberFlow value={summary.sets} />
              </b>
            </div>
            <Separator orientation="vertical" />
            <div className="flex flex-col items-center gap-0.5 px-3 py-3.5 text-center">
              <span className="text-xs text-muted-foreground">Reps</span>
              <b className="text-lg font-bold tabular-nums text-foreground">
                <NumberFlow value={summary.reps} />
              </b>
            </div>
            <Separator orientation="vertical" />
            <div className="flex flex-col items-center gap-0.5 px-3 py-3.5 text-center">
              <span className="text-xs text-muted-foreground">Time</span>
              <b className="text-lg font-bold tabular-nums text-foreground">
                {summary.durationSeconds ? formatElapsedTime(summary.durationSeconds) : "00:00"}
              </b>
            </div>
          </div>
        </Card>

        {summary.progressionSuggestions?.length > 0 && (
          <Card className="rounded-[28px] border bg-card p-4 gap-3" aria-label="Ready to level up">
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
                  <Button
                    type="button"
                    variant={applied ? "secondary" : "default"}
                    className="h-10 px-5 rounded-xl font-medium"
                    disabled={applied}
                    onClick={() => {
                      onApplyExerciseProgression(item.exerciseId, item.nextLevel);
                      setAcceptedSuggestions((prev) => ({ ...prev, [item.exerciseId]: true }));
                    }}
                  >
                    {applied ? "Updated" : "Accept"}
                  </Button>
                </div>
              );
            })}
          </Card>
        )}

        {(upgradedTrack || (summary.canAdvance && nextTrack)) && (
          <Card className="rounded-[28px] border bg-card p-4 gap-3" aria-label="Track upgrade">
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
                <Button
                  type="button"
                  variant="secondary"
                  className="h-10 px-5 rounded-xl font-medium"
                  disabled
                >
                  Updated
                </Button>
              ) : (
                nextTrack && (
                  <Button
                    type="button"
                    variant="default"
                    className="h-10 px-5 rounded-xl font-medium"
                    onClick={() => {
                      onUpgradeTrack(nextTrack);
                      setUpgradedTrack(nextTrack);
                    }}
                  >
                    Accept
                  </Button>
                )
              )}
            </div>
          </Card>
        )}

        {summary.prs?.length > 0 && (
          <Card className="rounded-2xl border bg-card p-4 gap-3">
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
          </Card>
        )}

        {summary.muscles.length > 0 && (
          <Card className="rounded-2xl border bg-card p-4 gap-3">
            <div className="mobile-section-heading">
              <h2>Muscles trained</h2>
            </div>
            <div className="mobile-summary-muscle-tags">
              {summary.muscles.map((muscle) => (
                <span key={muscle}>{muscle}</span>
              ))}
            </div>
          </Card>
        )}
      </div>

      <footer className="mobile-summary-dock flex flex-col gap-2">
        <Button type="button" className="w-full h-12 rounded-xl font-semibold" onClick={onDone}>
          Done
        </Button>
        <Button
          type="button"
          variant="secondary"
          className="h-10 px-5 rounded-xl font-medium w-full"
          onClick={onViewProgress}
        >
          View progress
        </Button>
      </footer>
    </main>
  );
}
