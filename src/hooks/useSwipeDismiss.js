import { useEffect, useRef, useState } from "react";

export function useSwipeDismiss({ edge = "top", onDismiss }) {
  const elementRef = useRef(null);
  const startX = useRef(0);
  const startY = useRef(0);
  const currentX = useRef(0);
  const currentY = useRef(0);
  const lastX = useRef(0);
  const lastY = useRef(0);
  const lastTime = useRef(0);
  const frame = useRef(null);
  const exitTimer = useRef(null);
  const resetTimer = useRef(null);
  const pointerId = useRef(null);
  const dragging = useRef(false);
  const axis = useRef(null);
  const onDismissRef = useRef(onDismiss);
  const [swipeState, setSwipeState] = useState("");

  useEffect(() => {
    onDismissRef.current = onDismiss;
  }, [onDismiss]);

  useEffect(() => () => {
    if (frame.current) window.cancelAnimationFrame(frame.current);
    if (exitTimer.current) window.clearTimeout(exitTimer.current);
    if (resetTimer.current) window.clearTimeout(resetTimer.current);
  }, []);

  const paint = (x, y) => {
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

  const schedulePaint = (x, y) => {
    currentX.current = x;
    currentY.current = y;
    if (frame.current) return;
    frame.current = window.requestAnimationFrame(() => {
      frame.current = null;
      paint(currentX.current, currentY.current);
    });
  };

  const triggerDismiss = (dirX = 0, dirY = 0) => {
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

  const onPointerDown = (event) => {
    if (event.target.closest("button") || swipeState === "exiting") return;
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

  const onPointerMove = (event) => {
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

  const onPointerUp = (event) => {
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

  const onPointerCancel = (event) => {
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
