import { useEffect } from "react";

export function PlanGenerationScreen({
  frequency,
  onFinished,
}: {
  frequency?: number;
  onFinished: () => void;
}) {
  useEffect(() => {
    // The plan is built on submit. Warm the first screen during the short handoff.
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let cancelled = false;
    const dashboard = import("../../screens/TrainDashboard").catch(() => null);
    const timer = window.setTimeout(
      () => {
        void dashboard.then(() => {
          if (!cancelled) onFinished();
        });
      },
      reduced ? 300 : 900,
    );
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [onFinished]);

  return (
    <main className="plan-generation">
      <div role="status">
        <img src="/brand/preziv-symbol-inverse.svg" alt="" width="58" height="52" />
        <h1>Creating your plan</h1>
        {frequency && <p>{frequency} sessions per week</p>}
      </div>
    </main>
  );
}
