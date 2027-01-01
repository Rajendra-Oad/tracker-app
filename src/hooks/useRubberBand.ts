import { useEffect, useRef, type RefObject } from "react";

export interface UseRubberBandOptions {
  /** Maximum visual pull distance in pixels (default 40). */
  maxPull?: number;
  /** Damping factor controlling resistance (default 140). */
  damping?: number;
  /** Axis to rubber-band along (default "y"). */
  axis?: "y" | "x";
  /** Descendants with their own gesture handling, such as a 3D viewport. */
  ignoreSelector?: string;
}

function dampRubber(delta: number, maxPull: number, damping: number): number {
  const sign = delta < 0 ? -1 : 1;
  return sign * maxPull * (1 - Math.exp(-Math.abs(delta) / damping));
}

/**
 * Adds iOS-style rubber-band overscroll resistance and slow-in/slow-out
 * elastic snap-back (<= 340ms, within the Doherty Threshold) to a section.
 */
export function useRubberBand<T extends HTMLElement = HTMLElement>(
  options: UseRubberBandOptions = {},
): RefObject<T | null> {
  const { maxPull = 40, damping = 140, axis = "y", ignoreSelector } = options;
  const ref = useRef<T | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    let startCoord = 0;
    let tracking = false;
    let pulling = false;
    let activePull = 0;
    let resetTimer: number | null = null;

    const clearResetTimer = () => {
      if (resetTimer !== null) {
        window.clearTimeout(resetTimer);
        resetTimer = null;
      }
    };

    const canPullAtEdge = (delta: number): boolean => {
      if (axis === "x") {
        const scrollableX = el.scrollWidth > el.clientWidth + 1;
        if (!scrollableX) return false;
        const atStart = el.scrollLeft <= 0;
        const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1;
        return (atStart && delta > 0) || (atEnd && delta < 0);
      }

      const scrollableY = el.scrollHeight > el.clientHeight + 1;
      if (scrollableY) {
        const atTop = el.scrollTop <= 0;
        const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
        return (atTop && delta > 0) || (atBottom && delta < 0);
      }

      const atWindowTop = window.scrollY <= 0;
      const atWindowBottom =
        window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1;
      return (atWindowTop && delta > 0) || (atWindowBottom && delta < 0);
    };

    const onTouchStart = (event: TouchEvent) => {
      tracking =
        event.touches.length === 1 &&
        !(
          ignoreSelector &&
          event.target instanceof Element &&
          event.target.closest(ignoreSelector)
        );
      if (!tracking) {
        snapBack();
        return;
      }
      const touch = event.touches[0];
      startCoord = axis === "x" ? touch.clientX : touch.clientY;
      pulling = false;
      activePull = 0;
    };

    const onTouchMove = (event: TouchEvent) => {
      if (!tracking || event.touches.length !== 1) return;
      const touch = event.touches[0];
      const currentCoord = axis === "x" ? touch.clientX : touch.clientY;
      const delta = currentCoord - startCoord;

      if (!pulling) {
        if (Math.abs(delta) < 6 || !canPullAtEdge(delta)) return;
        clearResetTimer();
        pulling = true;
        el.style.transition = "none";
        el.style.willChange = "transform";
      }

      if (!canPullAtEdge(delta) && activePull === 0) {
        pulling = false;
        return;
      }

      const damped = dampRubber(delta, maxPull, damping);
      activePull = damped;
      if (axis === "x") {
        el.style.transform = `translate3d(${damped.toFixed(1)}px, 0, 0)`;
      } else {
        el.style.transform = `translate3d(0, ${damped.toFixed(1)}px, 0)`;
      }
    };

    const snapBack = () => {
      tracking = false;
      if (!pulling && activePull === 0) return;
      pulling = false;
      activePull = 0;
      el.style.transition =
        "transform 280ms var(--ease-slow-in-out, cubic-bezier(0.42, 0, 0.2, 1))";
      el.style.transform = "translate3d(0, 0, 0)";
      clearResetTimer();
      resetTimer = window.setTimeout(() => {
        el.style.transition = "";
        el.style.transform = "";
        el.style.transformOrigin = "";
        el.style.willChange = "";
      }, 350);
    };

    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: true });
    el.addEventListener("touchend", snapBack, { passive: true });
    el.addEventListener("touchcancel", snapBack, { passive: true });

    return () => {
      clearResetTimer();
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", snapBack);
      el.removeEventListener("touchcancel", snapBack);
      el.style.transition = "";
      el.style.transform = "";
      el.style.transformOrigin = "";
      el.style.willChange = "";
    };
  }, [axis, damping, maxPull, ignoreSelector]);

  return ref;
}
