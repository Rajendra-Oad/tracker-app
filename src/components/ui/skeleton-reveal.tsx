import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const revealedKeys = new Set<string>();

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
    if (ready) {
      if (revealKey) revealedKeys.add(revealKey);
      return true;
    }
    return Boolean(revealKey && revealedKeys.has(revealKey));
  });

  useEffect(() => {
    if (!ready || revealed) return;
    if (revealKey) revealedKeys.add(revealKey);
    setRevealed(true);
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
