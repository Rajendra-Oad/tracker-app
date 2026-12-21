import { useState, type FormEvent } from "react";
import { HardDrive, ShieldCheck } from "lucide-react";
import type { CookieConsentChoice } from "../../lib/cookieConsent";
import { triggerHaptic } from "../../lib/visualPreferences";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import { Separator } from "../ui/separator";
import { ToggleGroup, ToggleGroupItem } from "../ui/toggle-group";

export function HealthDisclaimerScreen({
  onAccept,
}: {
  onAccept: (consentChoice: CookieConsentChoice) => void;
}) {
  const [checked, setChecked] = useState(false);
  const [storageChoice, setStorageChoice] = useState<CookieConsentChoice>("accepted");
  const [error, setError] = useState("");
  const [errorTick, setErrorTick] = useState(0);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!checked) {
      setError("Please confirm that you understand this health notice before continuing.");
      setErrorTick((tick) => tick + 1);
      triggerHaptic([18, 30, 24]);
      return;
    }
    onAccept(storageChoice);
  };

  return (
    <main className="setup-shell bg-background">
      <section className="setup-card setup-step-1" aria-labelledby="disclaimer-title">
        <div className="setup-topbar">
          <span aria-hidden="true" />
          <div className="brand">PREZIV</div>
          <span className="setup-count">Welcome</span>
        </div>

        <form onSubmit={handleSubmit} className="setup-form slide-forward" noValidate>
          <div className="setup-heading">
            <span>Before you begin</span>
            <h1 id="disclaimer-title">Health &amp; local data notice</h1>
          </div>

          <div className="flex flex-col gap-3.5 py-1">
            <div className="flex items-start gap-3">
              <span
                className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-border bg-secondary text-foreground"
                aria-hidden="true"
              >
                <ShieldCheck className="size-4" />
              </span>
              <div className="grid gap-1.5 text-[13.5px] leading-relaxed text-foreground/85">
                <p>
                  PREZIV offers general bodyweight workout guidance for users aged 13 and older. It
                  is not medical advice.
                </p>
                <p className="text-muted-foreground">
                  Stop right away if you feel pain, dizziness, or unusual shortness of breath, and
                  consult a healthcare professional if you have an injury or medical condition.
                </p>
              </div>
            </div>
            <Separator />
            <div className="flex items-start gap-3">
              <span
                className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-border bg-secondary text-foreground"
                aria-hidden="true"
              >
                <HardDrive className="size-4" />
              </span>
              <p className="text-[13.5px] leading-relaxed text-foreground/85">
                All profile details and workout logs stay on this device in your browser (with
                export/import in Profile). Read{" "}
                <a
                  href="/legal.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-foreground underline underline-offset-4"
                >
                  Privacy &amp; terms
                </a>
                .
              </p>
            </div>
          </div>

          <div className="space-y-2 rounded-2xl border border-border bg-surface-muted/60 p-3">
            <span className="block text-xs font-medium text-muted-foreground">
              Offline storage &amp; asset caching (no tracking)
            </span>
            <ToggleGroup
              type="single"
              value={storageChoice}
              onValueChange={(val) => {
                if (val === "accepted" || val === "essential") setStorageChoice(val);
              }}
              aria-label="Offline storage preference"
              className="w-full"
            >
              <ToggleGroupItem value="accepted" className="h-11 flex-1 rounded-lg text-xs">
                Cache offline assets
              </ToggleGroupItem>
              <ToggleGroupItem value="essential" className="h-11 flex-1 rounded-lg text-xs">
                Essential only
              </ToggleGroupItem>
            </ToggleGroup>
          </div>

          <div className="space-y-2 pt-2">
            <div className="flex items-start gap-3">
              <Checkbox
                checked={checked}
                className="mt-0.5"
                aria-labelledby="accept-notice-label"
                aria-invalid={Boolean(error) || undefined}
                aria-describedby={error ? "disclaimer-accept-error" : undefined}
                onCheckedChange={(nextChecked) => {
                  const isChecked = Boolean(nextChecked);
                  setChecked(isChecked);
                  if (isChecked && error) setError("");
                }}
              />
              <label
                id="accept-notice-label"
                onClick={() => {
                  setChecked((prev) => {
                    const next = !prev;
                    if (next && error) setError("");
                    return next;
                  });
                }}
                className="cursor-pointer text-[13.5px] leading-snug text-foreground/90 select-none"
              >
                I understand that PREZIV is a fitness tracker, not medical advice, and that I train
                at my own risk.
              </label>
            </div>
            {error && (
              <p
                key={`disclaimer-error-${errorTick}`}
                id="disclaimer-accept-error"
                className="setup-field-error"
                role="alert"
              >
                {error}
              </p>
            )}
          </div>

          <div className="row !flex-col !items-stretch !justify-end !gap-3 setup-actions">
            <Button className="w-full h-12 rounded-xl font-semibold" type="submit">
              Accept &amp; continue
            </Button>
          </div>
        </form>
      </section>
    </main>
  );
}
