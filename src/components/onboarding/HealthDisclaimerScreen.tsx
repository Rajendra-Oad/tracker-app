import { useState, type FormEvent } from "react";

export function HealthDisclaimerScreen({ onAccept }: { onAccept: () => void }) {
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!checked) {
      setError("Please confirm that you understand this health notice before continuing.");
      return;
    }
    onAccept();
  };

  return (
    <main className="setup-shell">
      <section className="setup-card setup-step-1" aria-labelledby="disclaimer-title">
        <div className="setup-topbar">
          <span aria-hidden="true" />
          <div className="brand">HTF</div>
          <span className="setup-count">Notice</span>
        </div>

        <form onSubmit={handleSubmit} className="setup-form slide-forward" noValidate>
          <div className="setup-heading">
            <span>Before you begin</span>
            <h1 id="disclaimer-title">Health &amp; local data notice</h1>
          </div>

          <div className="setup-disclaimer-list">
            <p>HTF offers general bodyweight workout guidance for users aged 13 and older. It is not medical advice.</p>
            <p>Stop right away if you feel pain, dizziness, or unusual shortness of breath, and consult a healthcare professional before starting if you have an injury or medical condition.</p>
            <p>
              All profile details and workout logs stay on this device in your browser (with JSON export/import in Profile). Read{" "}
              <a href="/legal.html" target="_blank" rel="noopener noreferrer">Privacy &amp; terms</a>.
            </p>
          </div>

          <div className="setup-disclaimer-confirm">
            <label className="setup-checkbox-row" htmlFor="disclaimer-accept-checkbox">
              <input
                id="disclaimer-accept-checkbox"
                type="checkbox"
                checked={checked}
                aria-invalid={Boolean(error) || undefined}
                aria-describedby={error ? "disclaimer-accept-error" : undefined}
                onChange={(event) => {
                  setChecked(event.target.checked);
                  if (event.target.checked && error) setError("");
                }}
              />
              <span>I understand that HTF is a fitness tracker, not medical advice, and that I train at my own risk.</span>
            </label>
            {error && (
              <p id="disclaimer-accept-error" className="setup-field-error" role="alert">
                {error}
              </p>
            )}
          </div>

          <div className="row !flex-col !items-stretch !justify-end !gap-3 setup-actions">
            <button className="primary setup-next" type="submit">
              Accept &amp; continue<span aria-hidden="true">→</span>
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}
