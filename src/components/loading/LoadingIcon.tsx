import { useEffect, useId, useRef } from "react";
import { cn } from "@/lib/utils";

export interface LoadingIconProps {
  /** Target progress in [0, 1]. */
  progress: number;
  /** True when exact progress cannot be determined yet. */
  isIndeterminate?: boolean;
  /** True when critical assets are ready and the icon should finish filling. */
  isComplete?: boolean;
  /** Respect prefers-reduced-motion. */
  reducedMotion?: boolean;
  /** Incremented only on explicit retry to reset visual fill. */
  retryKey?: number;
  /** Called once the visual fill reaches 100% and settles. */
  onFillSettled?: () => void;
  /** Optional callback to sync displayed percentage with the smooth fill. */
  onDisplayProgress?: (value: number) => void;
  className?: string;
}

const VIEWBOX_MIN_X = -8;
const VIEWBOX_MAX_X = 128;
const DUMBBELL_BOTTOM_Y = 88;
const DUMBBELL_TOP_Y = 32;
const DUMBBELL_FILL_SPAN = DUMBBELL_BOTTOM_Y - DUMBBELL_TOP_Y;

function buildWavePath(fillRatio: number, timeSec: number, amplitude: number): string {
  const clamped = Math.max(0, Math.min(1, fillRatio));
  const yBase = DUMBBELL_BOTTOM_Y - clamped * DUMBBELL_FILL_SPAN;

  if (amplitude <= 0.01) {
    return `M${VIEWBOX_MIN_X},${yBase.toFixed(2)} L${VIEWBOX_MAX_X},${yBase.toFixed(2)} L${VIEWBOX_MAX_X},130 L${VIEWBOX_MIN_X},130 Z`;
  }

  let path = "";
  for (let x = VIEWBOX_MIN_X; x <= VIEWBOX_MAX_X; x += 2) {
    const primary = Math.sin(x * 0.08 + timeSec * 2.8) * amplitude;
    const secondary = Math.cos(x * 0.048 - timeSec * 1.9) * (amplitude * 0.35);
    const y = yBase + primary + secondary;
    path += x === VIEWBOX_MIN_X ? `M${x},${y.toFixed(2)}` : ` L${x},${y.toFixed(2)}`;
  }
  return `${path} L${VIEWBOX_MAX_X},130 L${VIEWBOX_MIN_X},130 Z`;
}

export function LoadingIcon({
  progress,
  isIndeterminate = false,
  isComplete = false,
  reducedMotion = false,
  retryKey = 0,
  onFillSettled,
  onDisplayProgress,
  className,
}: LoadingIconProps) {
  const uid = useId().replace(/:/g, "");
  const shapeId = `htf-dumbbell-shape-${uid}`;
  const clipId = `htf-dumbbell-clip-${uid}`;

  const svgRef = useRef<SVGSVGElement | null>(null);
  const wavePathRef = useRef<SVGPathElement | null>(null);
  const activeAnimRef = useRef<Animation | null>(null);
  const initialBootProgress =
    typeof window !== "undefined" &&
    typeof (window as Window & { __htfBootProgress?: number }).__htfBootProgress === "number"
      ? Math.max(
          0,
          Math.min(0.95, (window as Window & { __htfBootProgress?: number }).__htfBootProgress!),
        )
      : 0;
  const shownRef = useRef(initialBootProgress);
  const prevRetryKeyRef = useRef(retryKey);

  const targetRef = useRef(progress);
  const indeterminateRef = useRef(isIndeterminate);
  const completeRef = useRef(isComplete);
  const reducedMotionRef = useRef(reducedMotion);
  const settledFiredRef = useRef(false);
  const onFillSettledRef = useRef(onFillSettled);
  const onDisplayProgressRef = useRef(onDisplayProgress);

  targetRef.current = progress;
  indeterminateRef.current = isIndeterminate;
  completeRef.current = isComplete;
  reducedMotionRef.current = reducedMotion;
  onFillSettledRef.current = onFillSettled;
  onDisplayProgressRef.current = onDisplayProgress;

  // Reset settled guard and visual fill ONLY on explicit retry (never on initial mount handoff)
  useEffect(() => {
    if (prevRetryKeyRef.current !== retryKey) {
      prevRetryKeyRef.current = retryKey;
      settledFiredRef.current = false;
      shownRef.current = 0;
    }
  }, [retryKey]);

  // Reduced-motion static updates (no RAF loop)
  useEffect(() => {
    if (!reducedMotion) return undefined;
    const waveEl = wavePathRef.current;
    if (!waveEl) return undefined;

    const target = isComplete ? 1 : isIndeterminate ? 0.15 : Math.max(0, Math.min(1, progress));
    shownRef.current = target;
    waveEl.setAttribute("d", buildWavePath(target, 0, 0));
    onDisplayProgressRef.current?.(target);

    if (isComplete && !settledFiredRef.current) {
      settledFiredRef.current = true;
      onFillSettledRef.current?.();
    }
    return undefined;
  }, [reducedMotion, isComplete, isIndeterminate, progress]);

  // Smooth RAF liquid wave loop (stops automatically once settled)
  useEffect(() => {
    if (reducedMotion || settledFiredRef.current) return undefined;
    const waveEl = wavePathRef.current;
    if (!waveEl) return undefined;

    let rafId = 0;
    let running = true;
    let timeSec =
      typeof window !== "undefined" &&
      typeof (window as Window & { __htfBootTime?: number }).__htfBootTime === "number"
        ? (window as Window & { __htfBootTime?: number }).__htfBootTime!
        : 0;
    let lastNow = performance.now();

    const tick = (now: number) => {
      if (!running) return;
      const dt = Math.min((now - lastNow) / 1000, 0.05);
      lastNow = now;
      timeSec += dt;

      const isDoneTarget = completeRef.current;
      const isIndet = indeterminateRef.current && !isDoneTarget;
      const indetTarget = Math.max(shownRef.current, 0.32 * (1 - Math.exp(-timeSec * 0.45)));
      const rawTarget = isDoneTarget
        ? 1
        : isIndet
          ? indetTarget
          : Math.max(shownRef.current, Math.min(0.99, targetRef.current));

      // Smooth exponential approach with capped advance rate; strictly monotonic (never moves backward)
      const smoothing = 1 - Math.exp(-6.0 * dt);
      const desiredDelta = Math.max(0, (rawTarget - shownRef.current) * smoothing);
      const maxDelta = dt * (isDoneTarget ? 1.45 : 0.85);
      shownRef.current = Math.max(
        shownRef.current,
        shownRef.current + Math.min(desiredDelta, maxDelta),
      );

      const finishedFilling = isDoneTarget && shownRef.current > 0.995;
      const displayRatio = finishedFilling ? 1 : Math.max(0, Math.min(1, shownRef.current));

      // Smoothly dampen wave amplitude near empty/full edges
      const edgeDamp =
        displayRatio < 0.04
          ? displayRatio / 0.04
          : displayRatio > 0.94
            ? (1 - displayRatio) / 0.06
            : 1;
      const amp = finishedFilling ? 0 : 2.4 * Math.max(0, Math.min(1, edgeDamp));

      waveEl.setAttribute("d", buildWavePath(displayRatio, timeSec, amp));
      onDisplayProgressRef.current?.(displayRatio);

      if (finishedFilling) {
        running = false;
        if (!settledFiredRef.current) {
          settledFiredRef.current = true;
          if (
            !reducedMotionRef.current &&
            svgRef.current &&
            typeof svgRef.current.animate === "function"
          ) {
            activeAnimRef.current?.cancel();
            activeAnimRef.current = svgRef.current.animate(
              [{ transform: "scale(1)" }, { transform: "scale(1.06)" }, { transform: "scale(1)" }],
              { duration: 380, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
            );
          }
          onFillSettledRef.current?.();
        }
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      running = false;
      window.cancelAnimationFrame(rafId);
      activeAnimRef.current?.cancel();
    };
  }, [reducedMotion, isComplete]);

  const handlePointerDown = () => {
    if (reducedMotion || completeRef.current) return;
    if (svgRef.current && typeof svgRef.current.animate === "function") {
      activeAnimRef.current?.cancel();
      activeAnimRef.current = svgRef.current.animate(
        [{ transform: "scale(1)" }, { transform: "scale(1.045)" }, { transform: "scale(1)" }],
        { duration: 220, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
      );
    }
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(6);
    }
  };

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 120 120"
      role="img"
      aria-label="HTF loading icon"
      onPointerDown={handlePointerDown}
      className={cn(
        "w-[min(54vw,216px)] h-auto overflow-visible select-none touch-manipulation",
        className,
      )}
    >
      <defs>
        <g id={shapeId}>
          <rect x="30" y="54" width="60" height="12" />
          <rect x="18" y="34" width="14" height="52" rx="5" />
          <rect x="88" y="34" width="14" height="52" rx="5" />
          <rect x="6" y="44" width="12" height="32" rx="4" />
          <rect x="102" y="44" width="12" height="32" rx="4" />
        </g>
        <clipPath id={clipId}>
          <path ref={wavePathRef} d={buildWavePath(initialBootProgress, 0, 0)} />
        </clipPath>
      </defs>

      {/* Base unfilled silhouette */}
      <use
        href={`#${shapeId}`}
        fill="color-mix(in srgb, var(--muted) 18%, transparent)"
        stroke="var(--border)"
        strokeWidth="1.5"
      />

      {/* Liquid-filled monochrome layer */}
      <g clipPath={`url(#${clipId})`}>
        <use href={`#${shapeId}`} fill="var(--text)" />
      </g>
    </svg>
  );
}
