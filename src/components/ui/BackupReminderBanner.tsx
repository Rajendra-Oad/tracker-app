import { Button } from "./button";

export interface BackupReminderBannerProps {
  workoutCount: number;
  onExport: () => void;
  onDismiss: () => void;
}

export function BackupReminderBanner({
  workoutCount,
  onExport,
  onDismiss,
}: BackupReminderBannerProps) {
  return (
    <aside
      role="dialog"
      aria-label="Workout backup reminder"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(84px+env(safe-area-inset-bottom))] z-40 flex justify-center px-4"
    >
      <div className="pointer-events-auto w-full max-w-[400px] rounded-[28px] border border-border bg-surface p-4 shadow-lg">
        <div className="grid gap-1">
          <h2 className="text-[13px] font-semibold leading-tight text-text">
            Back up your workout data
          </h2>
          <p className="text-xs leading-relaxed text-muted-foreground">
            You&apos;ve logged {workoutCount} workouts on this device. Export a quick JSON backup so
            you never lose your progress.
          </p>
        </div>

        <div className="mt-3 flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-11 flex-1 rounded-xl text-xs font-medium"
            onClick={onDismiss}
          >
            Later
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-11 flex-1 rounded-xl text-xs font-semibold"
            onClick={onExport}
          >
            Export backup
          </Button>
        </div>
      </div>
    </aside>
  );
}
