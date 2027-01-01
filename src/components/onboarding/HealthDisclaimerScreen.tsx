import { useState, type FormEvent } from "react";
import { HardDrive, ShieldCheck } from "lucide-react";
import type { CookieConsentChoice } from "../../lib/cookieConsent";
import { triggerHaptic } from "../../lib/visualPreferences";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";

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
      setError("Check the box to continue.");
      setErrorTick((tick) => tick + 1);
      triggerHaptic([18, 30, 24]);
      return;
    }
    onAccept(storageChoice);
  };

  return (
    <main className="setup-shell bg-background">
      <section className="setup-card welcome-card" aria-labelledby="disclaimer-title">
        <form onSubmit={handleSubmit} className="setup-form" noValidate>
          <div className="setup-heading">
            <h1 id="disclaimer-title">Welcome to PREZIV</h1>
            <p>
              Plan bodyweight workouts, follow exercise guides and track your progress on this
              device.
            </p>
          </div>
          <div className="welcome-notice">
            <h2>
              <ShieldCheck aria-hidden="true" />
              Health notice
            </h2>
            <p>
              For ages 13 and up. If you have an injury or medical condition, check with a
              healthcare professional before training. Stop if you feel pain, dizziness or unusual
              shortness of breath.
            </p>
          </div>
          <div className="welcome-notice">
            <h2>
              <HardDrive aria-hidden="true" />
              Your data
            </h2>
            <p>
              Your profile and workouts are saved in this browser. Export a backup from Profile
              before clearing browser data.{" "}
              <a href="/legal.html" target="_blank" rel="noopener noreferrer">
                Privacy &amp; terms
              </a>
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={storageChoice === "accepted"}
            aria-labelledby="startup-label"
            aria-describedby="startup-description"
            className="welcome-storage"
            onClick={() =>
              setStorageChoice((choice) => (choice === "accepted" ? "essential" : "accepted"))
            }
          >
            <span>
              <strong id="startup-label">Faster startup</strong>
              <span id="startup-description">
                {storageChoice === "accepted"
                  ? "Keep startup files on this device."
                  : "Essentials only"}
              </span>
            </span>
            <span className="welcome-switch" aria-hidden="true" />
          </button>

          <div className="setup-actions grid gap-3">
            <label className="welcome-confirm">
              <Checkbox
                checked={checked}
                className="size-5 mt-px border-input"
                aria-labelledby="accept-notice-label"
                aria-invalid={Boolean(error) || undefined}
                aria-describedby={error ? "disclaimer-accept-error" : undefined}
                onCheckedChange={(value) => {
                  setChecked(value);
                  if (value) setError("");
                }}
              />
              <span id="accept-notice-label">
                I understand that PREZIV is a fitness tracker, not medical advice, and that I train
                at my own risk.
              </span>
            </label>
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
            <Button className="w-full h-12 rounded-xl font-semibold" type="submit">
              Accept &amp; continue
            </Button>
          </div>
        </form>
      </section>
    </main>
  );
}
