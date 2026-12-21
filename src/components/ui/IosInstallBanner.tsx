import { Button } from "./button";

export interface IosInstallBannerProps {
  onDismiss: () => void;
}

function IosShareGlyph() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="inline-block align-[-2px] text-text"
    >
      <path d="M12 3v12" />
      <path d="m8 7 4-4 4 4" />
      <path d="M4 13v6a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6" />
    </svg>
  );
}

export function IosInstallBanner({ onDismiss }: IosInstallBannerProps) {
  return (
    <aside
      role="dialog"
      aria-label="Add PREZIV to Home Screen"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(84px+env(safe-area-inset-bottom))] z-40 flex justify-center px-4"
    >
      <div className="pointer-events-auto w-full max-w-[400px] rounded-[28px] border border-border bg-surface p-4 shadow-lg">
        <div className="grid gap-1">
          <h2 className="text-[13px] font-semibold leading-tight text-text">
            Add PREZIV to your Home Screen
          </h2>
          <p className="text-xs leading-relaxed text-muted-foreground">
            iOS Safari may clear browser data after 7 days without use. Installing PREZIV keeps your
            workouts saved offline.
          </p>
        </div>

        <ol className="mt-3 grid gap-2 rounded-2xl border border-border bg-surface-muted/70 p-3 text-xs text-muted-foreground">
          <li className="flex items-center gap-2.5">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-border bg-surface-raised text-[11px] font-semibold text-text">
              1
            </span>
            <span>
              Tap the <strong className="font-medium text-text">Share</strong> button{" "}
              <IosShareGlyph /> in Safari&apos;s toolbar
            </span>
          </li>
          <li className="flex items-center gap-2.5">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-border bg-surface-raised text-[11px] font-semibold text-text">
              2
            </span>
            <span>
              Tap <strong className="font-medium text-text">Add to Home Screen</strong>
            </span>
          </li>
        </ol>

        <div className="mt-3 flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-11 flex-1 rounded-xl text-xs font-medium"
            onClick={onDismiss}
          >
            Got it
          </Button>
        </div>
      </div>
    </aside>
  );
}
