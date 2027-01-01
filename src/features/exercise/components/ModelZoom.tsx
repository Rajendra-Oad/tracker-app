import { useEffect, useState, type RefObject } from "react";
import { Minus, Plus } from "lucide-react";

// The offsets are fractions of the viewport measured from its center.
export const fittedView = { scale: 1, x: 0, y: 0 };
export type ModelView = typeof fittedView;
const maxScale = 1.3;

export function ModelZoom({
  stageRef,
  viewRef,
}: {
  stageRef: RefObject<HTMLDivElement | null>;
  viewRef: RefObject<ModelView>;
}) {
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    let pinchDistance = 0;
    let pinchStart = fittedView;
    const zoomAt = (from: ModelView, factor: number, x: number, y: number) => {
      const rect = (stage.querySelector("canvas") ?? stage).getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const next = Math.max(1, Math.min(maxScale, from.scale * factor));
      const ratio = next / from.scale;
      // Keep the point under the cursor or pinch midpoint stationary.
      const offset = (previous: number, point: number) => {
        const limit = (next - 1) / 2;
        return Math.max(-limit, Math.min(limit, previous * ratio + point * (ratio - 1)));
      };
      viewRef.current = {
        scale: next,
        x: offset(from.x, (x - rect.left) / rect.width - 0.5),
        y: offset(from.y, (y - rect.top) / rect.height - 0.5),
      };
      setScale(next);
    };
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : 1);
      zoomAt(viewRef.current, Math.exp(-delta * 0.001), event.clientX, event.clientY);
    };
    const pinch = (event: TouchEvent) => {
      if (event.touches.length !== 2) {
        pinchDistance = 0;
        return;
      }
      if (event.cancelable) event.preventDefault();
      const [a, b] = event.touches;
      const distance = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      if (!pinchDistance) {
        pinchDistance = distance;
        pinchStart = viewRef.current;
        return;
      }
      zoomAt(
        pinchStart,
        distance / pinchDistance,
        (a.clientX + b.clientX) / 2,
        (a.clientY + b.clientY) / 2,
      );
    };
    const events = ["touchstart", "touchmove", "touchend", "touchcancel"] as const;
    stage.addEventListener("wheel", wheel, { passive: false });
    for (const event of events) stage.addEventListener(event, pinch, { passive: false });
    return () => {
      stage.removeEventListener("wheel", wheel);
      for (const event of events) stage.removeEventListener(event, pinch);
      viewRef.current = fittedView;
    };
  }, [stageRef, viewRef]);

  const change = (value: number) => {
    const next = Math.max(1, Math.min(maxScale, Math.round(value * 10) / 10));
    viewRef.current = { ...fittedView, scale: next };
    setScale(next);
  };

  return (
    <div
      role="group"
      aria-label="Model zoom"
      className="mobile-stage-zoom absolute bottom-3 left-3 z-2 flex h-8 items-center rounded-full border border-white/10 bg-black/40 text-white backdrop-blur-md"
      onClick={(event) => event.stopPropagation()}
    >
      <button
        type="button"
        aria-label="Zoom out"
        disabled={scale <= 1}
        onClick={() => change(scale - 0.1)}
      >
        <Minus size={14} />
      </button>
      <button
        type="button"
        aria-label="Reset zoom"
        className="text-xs font-medium tabular-nums"
        onClick={() => change(1)}
      >
        {Number(scale.toFixed(2))}×
      </button>
      <button
        type="button"
        aria-label="Zoom in"
        disabled={scale >= maxScale}
        onClick={() => change(scale + 0.1)}
      >
        <Plus size={14} />
      </button>
    </div>
  );
}
