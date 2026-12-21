import { Button } from "./button";
import type { CookieConsentChoice } from "../../lib/cookieConsent";

export interface CookieConsentBannerProps {
  onSelect: (choice: CookieConsentChoice) => void;
}

export function CookieConsentBanner({ onSelect }: CookieConsentBannerProps) {
  return (
    <aside
      role="dialog"
      aria-label="Cookies and local storage notice"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(84px+env(safe-area-inset-bottom))] z-40 flex justify-center px-4"
    >
      <div className="pointer-events-auto w-full max-w-[400px] rounded-[28px] border border-border bg-surface p-4 shadow-lg">
        <div className="flex items-start justify-between gap-3">
          <div className="grid gap-1">
            <h2 className="text-[13px] font-semibold leading-tight text-text">
              Cookies &amp; local storage
            </h2>
            <p className="text-xs leading-relaxed text-muted-foreground">
              PREZIV uses essential browser storage to save your workouts offline and, if accepted,
              keeps startup assets cached. No tracking, analytics, or ad cookies are used.{" "}
              <a
                href="/legal.html#cookies"
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-2 text-text/85 hover:text-text"
              >
                Cookie &amp; privacy policy
              </a>
            </p>
          </div>
        </div>
        <div className="mt-3 flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-11 flex-1 rounded-xl text-xs font-medium"
            onClick={() => onSelect("essential")}
          >
            Essential only
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-11 flex-1 rounded-xl text-xs font-semibold"
            onClick={() => onSelect("accepted")}
          >
            Accept
          </Button>
        </div>
      </div>
    </aside>
  );
}
