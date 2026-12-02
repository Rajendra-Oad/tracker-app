import { useEffect, useState, type ReactNode } from "react";
import { cn } from "cn";

const revealedKeys = new Set<string>();

function readCssNumber(name: string, fallback: number): number {
  if (typeof window === "undefined") return fallback;
  const value = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
  return Number.isFinite(value) ? value : fallback;
}

export function SkeletonReveal({
  skeleton,
  children,
  className,
  ready = true,
  revealKey,
}: {
  skeleton: ReactNode;
  children: ReactNode;
  className?: string;
  ready?: boolean;
  revealKey?: string;
}) {
  const [revealed, setRevealed] = useState(() => {
    if (revealKey && revealedKeys.has(revealKey)) return true;
    if (typeof window === "undefined") return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  useEffect(() => {
    if (!ready || revealed) {
      if (revealed && revealKey) revealedKeys.add(revealKey);
      return undefined;
    }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      if (revealKey) revealedKeys.add(revealKey);
      setRevealed(true);
      return undefined;
    }

    const pulseDur = readCssNumber("--pulse-dur", 1000);
    const pulseCount = readCssNumber("--pulse-count", 1);
    const totalMs = Math.max(0, pulseDur * pulseCount);

    const timer = window.setTimeout(() => {
      if (revealKey) revealedKeys.add(revealKey);
      setRevealed(true);
    }, totalMs);

    return () => window.clearTimeout(timer);
  }, [ready, revealed, revealKey]);

  return (
    <div
      className={cn("t-skel", revealed && "is-revealed", className)}
      data-state={revealed ? "revealed" : "loading"}
      aria-busy={!revealed}
    >
      <div className={cn("t-skel-skeleton", !revealed && "is-pulsing")} aria-hidden={revealed}>
        {skeleton}
      </div>
      <div className="t-skel-content" aria-hidden={!revealed}>
        {children}
      </div>
    </div>
  );
}
