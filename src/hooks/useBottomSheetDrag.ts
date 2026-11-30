import {
  useCallback,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";

interface SheetDragState {
  pointerId: number;
  startY: number;
  prevY: number;
  prevTime: number;
  lastY: number;
  lastTime: number;
  baseHeight: number;
  moved: boolean;
}

export function useBottomSheetDrag(
  dialogRef: RefObject<HTMLElement | null>,
  onDismiss: () => void,
) {
  const dragState = useRef<SheetDragState | null>(null);
  const justDragged = useRef(false);
  const [expanded, setExpanded] = useState(false);
  const [dragStyle, setDragStyle] = useState<CSSProperties | null>(null);

  const resetSheet = useCallback(() => {
    setExpanded(false);
    setDragStyle(null);
    dragState.current = null;
  }, []);

  const handleDragStart = (event: ReactPointerEvent<HTMLElement>) => {
    const target = event.target as HTMLElement | null;
    if (
      target?.closest(
        "button:not(.mobile-sheet-handle-button), a, input, select, .mobile-dialog-close",
      )
    )
      return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    const rect = dialog.getBoundingClientRect();
    const now = performance.now();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    dragState.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      prevY: event.clientY,
      prevTime: now,
      lastY: event.clientY,
      lastTime: now,
      baseHeight: rect.height,
      moved: false,
    };
  };

  const handleDragMove = (event: ReactPointerEvent<HTMLElement>) => {
    const drag = dragState.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dy = event.clientY - drag.startY;
    if (!drag.moved && Math.abs(dy) < 6) return;
    drag.moved = true;
    const now = performance.now();
    if (now - drag.lastTime >= 16) {
      drag.prevY = drag.lastY;
      drag.prevTime = drag.lastTime;
    }
    drag.lastY = event.clientY;
    drag.lastTime = now;

    const viewportH = window.innerHeight || 800;
    if (dy < 0) {
      const nextHeight = Math.min(viewportH, drag.baseHeight - dy);
      const radiusRatio = Math.max(
        0,
        1 - (nextHeight - drag.baseHeight) / Math.max(1, viewportH - drag.baseHeight),
      );
      setDragStyle({
        height: `${nextHeight}px`,
        maxHeight: `${viewportH}px`,
        borderRadius: `${Math.round(24 * radiusRatio)}px ${Math.round(24 * radiusRatio)}px 0 0`,
        transition: "none",
      });
      return;
    }

    if (expanded) {
      const collapsedTarget = Math.round(viewportH * 0.75);
      if (drag.baseHeight - dy >= collapsedTarget) {
        const nextHeight = drag.baseHeight - dy;
        setDragStyle({
          height: `${nextHeight}px`,
          maxHeight: `${nextHeight}px`,
          transition: "none",
        });
      } else {
        const extraDown = dy - (drag.baseHeight - collapsedTarget);
        setDragStyle({
          height: `${collapsedTarget}px`,
          maxHeight: `${collapsedTarget}px`,
          transform: `translateY(${Math.max(0, extraDown)}px)`,
          transition: "none",
        });
      }
      return;
    }

    setDragStyle({
      transform: `translateY(${Math.max(0, dy)}px)`,
      transition: "none",
    });
  };

  const handleDragEnd = (event: ReactPointerEvent<HTMLElement>) => {
    const drag = dragState.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    dragState.current = null;
    if (!drag.moved) return;

    justDragged.current = true;
    window.setTimeout(() => {
      justDragged.current = false;
    }, 100);
    const dy = event.clientY - drag.startY;
    const elapsed = Math.max(16, performance.now() - drag.prevTime);
    const velocity = (event.clientY - drag.prevY) / elapsed;
    setDragStyle(null);

    if (dy < -45 || velocity < -0.45) {
      setExpanded(true);
      return;
    }
    if (expanded) {
      if (dy > 200 || velocity > 0.7) onDismiss();
      else if (dy > 45 || velocity > 0.3) setExpanded(false);
      return;
    }
    if (dy > 90 || velocity > 0.45) {
      onDismiss();
    }
  };

  const handleDragCancel = (event: ReactPointerEvent<HTMLElement>) => {
    if (!dragState.current) return;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    dragState.current = null;
    setDragStyle(null);
  };

  const toggleExpand = () => {
    if (justDragged.current) {
      justDragged.current = false;
      return;
    }
    setExpanded((value) => !value);
  };

  return {
    expanded,
    dragStyle,
    resetSheet,
    handleDragStart,
    handleDragMove,
    handleDragEnd,
    handleDragCancel,
    toggleExpand,
  };
}
