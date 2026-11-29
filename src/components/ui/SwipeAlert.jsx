import { useRef, useState } from "react";

function SwipeAlertCard({ alert, index, total, onDismiss }) {
  const alertRef = useRef(null);
  const startX = useRef(null);
  const startY = useRef(null);
  const currentX = useRef(0);
  const lastX = useRef(0);
  const lastTime = useRef(0);
  const frame = useRef(null);
  const pointerId = useRef(null);
  const dragging = useRef(false);
  const horizontal = useRef(false);
  const [interaction, setInteraction] = useState("");

  const paint = (x) => {
    const node = alertRef.current;
    if (!node) return;
    const rotation = Math.max(-6, Math.min(6, x * 0.03));
    const scale = 1 - Math.min(Math.abs(x) / 1800, 0.05);
    const opacity = 1 - Math.min(Math.abs(x) / 480, 0.48);
    node.style.setProperty("--drag-x", `${x}px`);
    node.style.setProperty("--drag-rotation", `${rotation}deg`);
    node.style.setProperty("--drag-scale", `${scale}`);
    node.style.setProperty("--drag-opacity", `${opacity}`);
  };

  const schedulePaint = (x) => {
    currentX.current = x;
    if (frame.current) return;
    frame.current = window.requestAnimationFrame(() => {
      frame.current = null;
      paint(currentX.current);
    });
  };

  const dismiss = (direction = 1) => {
    if (interaction.startsWith("exit")) return;
    if (frame.current) window.cancelAnimationFrame(frame.current);
    const node = alertRef.current;
    node?.style.setProperty("--dismiss-x", `${direction * 115}%`);
    node?.style.setProperty("--dismiss-rotation", `${direction * 4}deg`);
    dragging.current = false;
    horizontal.current = false;
    pointerId.current = null;
    setInteraction(direction > 0 ? "exit-right" : "exit-left");
    window.setTimeout(() => onDismiss(alert.id), 240);
  };

  const reset = () => {
    dragging.current = false;
    horizontal.current = false;
    pointerId.current = null;
    if (frame.current) window.cancelAnimationFrame(frame.current);
    currentX.current = 0;
    setInteraction("returning");
    paint(0);
    window.setTimeout(() => setInteraction(""), 280);
  };

  const handlePointerDown = (event) => {
    if (event.target.closest("button") || interaction.startsWith("exit")) return;
    startX.current = event.clientX;
    startY.current = event.clientY;
    lastX.current = event.clientX;
    lastTime.current = performance.now();
    pointerId.current = event.pointerId;
    dragging.current = true;
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const handlePointerMove = (event) => {
    if (!dragging.current || pointerId.current !== event.pointerId) return;
    const dx = event.clientX - startX.current;
    const dy = event.clientY - startY.current;
    if (!horizontal.current) {
      if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) {
        event.currentTarget.releasePointerCapture?.(event.pointerId);
        reset();
        return;
      }
      if (Math.abs(dx) < 3) return;
      horizontal.current = true;
      setInteraction("dragging");
    }
    event.preventDefault();
    lastX.current = event.clientX;
    lastTime.current = performance.now();
    schedulePaint(dx);
  };

  const handlePointerUp = (event) => {
    if (!dragging.current || pointerId.current !== event.pointerId) return;
    const dx = currentX.current;
    const elapsed = Math.max(performance.now() - lastTime.current, 1);
    const velocity = (event.clientX - lastX.current) / elapsed;
    const shouldDismiss = horizontal.current && (Math.abs(dx) > 95 || Math.abs(velocity) > 0.6);
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    if (shouldDismiss) dismiss(dx === 0 ? (velocity > 0 ? 1 : -1) : Math.sign(dx));
    else reset();
  };

  const handlePointerCancel = (event) => {
    if (!dragging.current) return;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    reset();
  };

  const depth = Math.max(0, total - 1 - index);

  return (
    <div
      ref={alertRef}
      role="alert"
      style={{ "--stack-depth": depth }}
      className={`setup-alert ${interaction ? `setup-alert-${interaction}` : "setup-alert-idle"}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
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
        onClick={() => dismiss(1)}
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
