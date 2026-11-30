import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

export function useSwipeDismiss({
  edge = "top",
  onDismiss,
}: {
  edge?: "top" | "bottom";
  onDismiss?: () => void;
}) {
  const elementRef = useRef<HTMLDivElement | null>(null);
  const startX = useRef(0);
  const startY = useRef(0);
  const currentX = useRef(0);
  const currentY = useRef(0);
  const lastX = useRef(0);
  const lastY = useRef(0);
  const lastTime = useRef(0);
  const frame = useRef<number | null>(null);
  const exitTimer = useRef<number | null>(null);
  const resetTimer = useRef<number | null>(null);
  const pointerId = useRef<number | null>(null);
  const dragging = useRef(false);
  const axis = useRef<"x" | "y" | null>(null);
  const onDismissRef = useRef(onDismiss);
  const [swipeState, setSwipeState] = useState<"" | "dragging" | "returning" | "exiting">("");

  useEffect(() => {
    onDismissRef.current = onDismiss;
  }, [onDismiss]);

  useEffect(() => () => {
    if (frame.current) window.cancelAnimationFrame(frame.current);
    if (exitTimer.current) window.clearTimeout(exitTimer.current);
    if (resetTimer.current) window.clearTimeout(resetTimer.current);
  }, []);

  const paint = (x: number, y: number) => {
    const node = elementRef.current;
    if (!node) return;
    const rotation = Math.max(-6, Math.min(6, x * 0.03));
    const distance = Math.hypot(x, y);
    const scale = 1 - Math.min(distance / 1800, 0.05);
    const opacity = 1 - Math.min(distance / 420, 0.5);
    node.style.setProperty("--drag-x", `${x}px`);
    node.style.setProperty("--drag-y", `${y}px`);
    node.style.setProperty("--drag-rotation", `${rotation}deg`);
    node.style.setProperty("--drag-scale", `${scale}`);
    node.style.setProperty("--drag-opacity", `${opacity}`);
  };

  const schedulePaint = (x: number, y: number) => {
    currentX.current = x;
    currentY.current = y;
    if (frame.current) return;
    frame.current = window.requestAnimationFrame(() => {
      frame.current = null;
      paint(currentX.current, currentY.current);
    });
  };

  const triggerDismiss = (dirX: number = 0, dirY: number = 0) => {
    if (swipeState === "exiting") return;
    if (frame.current) {
      window.cancelAnimationFrame(frame.current);
      frame.current = null;
    }
    paint(currentX.current, currentY.current);
    const node = elementRef.current;
    const outX = dirX ? `${dirX * 115}%` : `${currentX.current}px`;
    const outY = dirY ? `${dirY * 125}%` : `${currentY.current}px`;
    node?.style.setProperty("--dismiss-x", outX);
    node?.style.setProperty("--dismiss-y", outY);
    node?.style.setProperty("--dismiss-rotation", `${dirX * 4}deg`);
    dragging.current = false;
    axis.current = null;
    pointerId.current = null;
    setSwipeState("exiting");
    exitTimer.current = window.setTimeout(() => {
      onDismissRef.current?.();
    }, 210);
  };

  const reset = () => {
    dragging.current = false;
    axis.current = null;
    pointerId.current = null;
    if (frame.current) window.cancelAnimationFrame(frame.current);
    currentX.current = 0;
    currentY.current = 0;
    setSwipeState("returning");
    paint(0, 0);
    resetTimer.current = window.setTimeout(() => setSwipeState(""), 240);
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement | null;
    if (target?.closest("button") || swipeState === "exiting") return;
    if (resetTimer.current) window.clearTimeout(resetTimer.current);
    startX.current = event.clientX;
    startY.current = event.clientY;
    lastX.current = event.clientX;
    lastY.current = event.clientY;
    lastTime.current = performance.now();
    pointerId.current = event.pointerId;
    dragging.current = true;
    axis.current = null;
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragging.current || pointerId.current !== event.pointerId) return;
    const dx = event.clientX - startX.current;
    const dy = event.clientY - startY.current;
    if (!axis.current) {
      if (Math.abs(dx) < 4 && Math.abs(dy) < 4) return;
      axis.current = Math.abs(dx) >= Math.abs(dy) ? "x" : "y";
      setSwipeState("dragging");
    }
    event.preventDefault();
    lastX.current = event.clientX;
    lastY.current = event.clientY;
    lastTime.current = performance.now();
    if (axis.current === "x") {
      schedulePaint(dx, 0);
      return;
    }
    const alongDismissEdge = edge === "bottom" ? dy > 0 : dy < 0;
    const dampedY = alongDismissEdge ? dy : dy * 0.22;
    schedulePaint(0, dampedY);
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragging.current || pointerId.current !== event.pointerId) return;
    const rawDx = event.clientX - startX.current;
    const rawDy = event.clientY - startY.current;
    if (axis.current === "x") {
      currentX.current = rawDx;
      currentY.current = 0;
    } else if (axis.current === "y") {
      const alongDismissEdge = edge === "bottom" ? rawDy > 0 : rawDy < 0;
      currentX.current = 0;
      currentY.current = alongDismissEdge ? rawDy : rawDy * 0.22;
    }
    const dx = currentX.current;
    const dy = currentY.current;
    const elapsed = Math.max(performance.now() - lastTime.current, 1);
    const vx = (event.clientX - lastX.current) / elapsed;
    const vy = (event.clientY - lastY.current) / elapsed;
    event.currentTarget.releasePointerCapture?.(event.pointerId);

    if (axis.current === "x" && (Math.abs(dx) > 72 || Math.abs(vx) > 0.48)) {
      const dirX = dx === 0 ? (vx >= 0 ? 1 : -1) : Math.sign(dx);
      triggerDismiss(dirX, 0);
      return;
    }
    if (axis.current === "y") {
      const dismissTop = edge === "top" && (dy < -36 || vy < -0.35);
      const dismissBottom = edge === "bottom" && (dy > 36 || vy > 0.35);
      if (dismissTop) {
        triggerDismiss(0, -1);
        return;
      }
      if (dismissBottom) {
        triggerDismiss(0, 1);
        return;
      }
    }
    reset();
  };

  const onPointerCancel = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    reset();
  };

  return {
    ref: elementRef,
    swipeState,
    triggerDismiss,
    swipeProps: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
    },
  };
}
