import { useSwipeDismiss } from "../../hooks/useSwipeDismiss";

function SwipeAlertCard({ alert, index, total, onDismiss }) {
  const { ref, swipeState, triggerDismiss, swipeProps } = useSwipeDismiss({
    edge: "top",
    onDismiss: () => onDismiss(alert.id),
  });

  const depth = Math.max(0, total - 1 - index);
  const swipeClass = swipeState ? `swipe-${swipeState}` : "setup-alert-idle";

  return (
    <div
      ref={ref}
      role="alert"
      style={{ "--stack-depth": depth }}
      className={`setup-alert swipe-dismissible ${swipeClass}`}
      {...swipeProps}
    >
      <span className="setup-alert-icon" aria-hidden="true">
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
          <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.5" />
          <path d="M8 5.2v3.6M8 11.2h.01" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </span>
      <span className="setup-alert-text">{alert.message}</span>
      <button
        type="button"
        className="setup-alert-close"
        aria-label="Dismiss message"
        onClick={() => triggerDismiss(1, 0)}
      >
        ×
      </button>
    </div>
  );
}

export function SwipeAlertStack({ alerts, onDismiss }) {
  if (!alerts?.length) return null;
  return (
    <div className="setup-alert-stack">
      {alerts.map((alert, index) => (
        <SwipeAlertCard
          key={alert.id}
          alert={alert}
          index={index}
          total={alerts.length}
          onDismiss={onDismiss}
        />
      ))}
    </div>
  );
}
