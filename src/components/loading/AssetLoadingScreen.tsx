import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { Button } from "../ui/button";
import { buildStartupAssetManifest } from "../../data/assetManifest";
import { useAssetPreloader } from "../../hooks/useAssetPreloader";
import { LoadingIcon } from "./LoadingIcon";

export interface AssetLoadingScreenProps {
  hasProfile: boolean;
  initialTab: "today" | "plan" | "progress";
  onComplete: () => void;
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false,
  );

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return undefined;
    }
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReduced(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  return reduced;
}

export function AssetLoadingScreen({
  hasProfile,
  initialTab,
  onComplete,
}: AssetLoadingScreenProps) {
  const reducedMotion = usePrefersReducedMotion();
  const [exiting, setExiting] = useState(false);
  const [contentFading, setContentFading] = useState(false);
  const [fillSettled, setFillSettled] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  const pctRef = useRef<HTMLDivElement | null>(null);
  const exitDelayTimerRef = useRef<number | null>(null);
  const curtainTimerRef = useRef<number | null>(null);
  const unmountTimerRef = useRef<number | null>(null);
  const completedRef = useRef(false);

  const manifest = useMemo(
    () => buildStartupAssetManifest({ hasProfile, initialTab }),
    [hasProfile, initialTab],
  );

  const { status, progress, isIndeterminate, stageMessage, failedAssets, retry, continueAnyway } =
    useAssetPreloader({
      manifest,
      minDisplayMs: 160,
      reducedMotion,
    });

  useEffect(() => {
    return () => {
      if (exitDelayTimerRef.current !== null) {
        window.clearTimeout(exitDelayTimerRef.current);
      }
      if (curtainTimerRef.current !== null) {
        window.clearTimeout(curtainTimerRef.current);
      }
      if (unmountTimerRef.current !== null) {
        window.clearTimeout(unmountTimerRef.current);
      }
    };
  }, []);

  const handleDisplayProgress = useCallback((ratio: number) => {
    const clamped = Math.max(0, Math.min(1, ratio));
    if (pctRef.current) {
      pctRef.current.textContent = `${Math.round(clamped * 100)}%`;
    }
  }, []);

  const handleFillSettled = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    setFillSettled(true);

    if (pctRef.current) {
      pctRef.current.textContent = "100%";
    }

    if (reducedMotion) {
      exitDelayTimerRef.current = window.setTimeout(() => {
        setExiting(true);
        unmountTimerRef.current = window.setTimeout(() => {
          onComplete();
        }, 80);
      }, 60);
      return;
    }

    // Two-stage Awwwards / Three.js curtain choreography:
    // 1. Hold 100% briefly, fade & lift inner HUD
    // 2. Sweep monochrome curtain upward with expo-in-out easing
    exitDelayTimerRef.current = window.setTimeout(() => {
      setContentFading(true);
      curtainTimerRef.current = window.setTimeout(() => {
        setExiting(true);
        unmountTimerRef.current = window.setTimeout(() => {
          onComplete();
        }, 520);
      }, 120);
    }, 180);
  }, [onComplete, reducedMotion]);

  const handleRetry = useCallback(() => {
    completedRef.current = false;
    setFillSettled(false);
    setContentFading(false);
    setExiting(false);
    setRetryKey((k) => k + 1);
    retry();
  }, [retry]);

  const criticalFailures = failedAssets.filter((item) => item.critical);
  const showIndeterminateBar = isIndeterminate && status === "loading";

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading HTF"
      className={cn(
        "fixed inset-0 z-[120] flex h-dvh w-full flex-col items-center justify-between bg-page text-text select-none will-change-transform",
        "pt-[max(20px,env(safe-area-inset-top))] pb-[max(20px,env(safe-area-inset-bottom))] px-6",
        reducedMotion
          ? "transition-opacity duration-75 ease-out"
          : "transition-transform duration-500 ease-[cubic-bezier(0.76,0,0.24,1)]",
        exiting
          ? reducedMotion
            ? "pointer-events-none opacity-0"
            : "pointer-events-none -translate-y-full"
          : "translate-y-0 opacity-100",
      )}
    >
      {/* 1. Top architectural HUD */}
      <header
        className={cn(
          "flex w-full max-w-[390px] items-center justify-between border-b border-border/50 pb-3 pt-2",
          !reducedMotion && "transition-[opacity,transform] duration-200 ease-out",
          contentFading ? "opacity-0 -translate-y-2" : "opacity-100 translate-y-0",
        )}
      >
        <span className="text-[1.5rem] font-extrabold tracking-[-0.06em] text-text leading-none">
          HTF
        </span>
        <span className="text-[10px] font-medium uppercase tracking-[0.18em] text-text/50 tabular-nums">
          {status === "ready" ? "SYS // READY" : "BOOT // 01"}
        </span>
      </header>

      {/* 2. Center dumbbell icon, percentage & stage */}
      <div
        className={cn(
          "flex w-full max-w-[340px] flex-col items-center justify-center",
          !reducedMotion && "transition-[opacity,transform] duration-200 ease-out",
          contentFading ? "opacity-0 -translate-y-2.5" : "opacity-100 translate-y-0",
        )}
      >
        <LoadingIcon
          progress={progress}
          isIndeterminate={showIndeterminateBar}
          isComplete={status === "ready"}
          reducedMotion={reducedMotion}
          retryKey={retryKey}
          onDisplayProgress={handleDisplayProgress}
          onFillSettled={handleFillSettled}
        />

        <div className="mt-7 flex w-full flex-col items-center text-center">
          <div
            ref={pctRef}
            className="min-h-[3.25rem] text-[3.25rem] font-semibold leading-none tracking-[-0.04em] tabular-nums text-text"
          >
            {status === "ready" || fillSettled
              ? "100%"
              : `${Math.round(
                  (typeof window !== "undefined" &&
                  typeof (window as Window & { __htfBootProgress?: number }).__htfBootProgress ===
                    "number"
                    ? (window as Window & { __htfBootProgress?: number }).__htfBootProgress!
                    : 0) * 100,
                )}%`}
          </div>

          <p
            key={stageMessage}
            className={cn(
              "mt-3 min-h-[1.375rem] text-[15px] font-medium text-text/75",
              !reducedMotion && "animate-in fade-in duration-200",
            )}
          >
            {stageMessage}
          </p>

          {status === "error" && (
            <div className="mt-5 flex w-full flex-col items-center gap-3 rounded-[28px] border border-border bg-surface p-4 text-center">
              <p className="text-xs leading-relaxed text-muted">
                {criticalFailures.length > 0
                  ? `Could not load ${criticalFailures.map((f) => f.label.toLowerCase()).join(", ")}. Check your connection and try again.`
                  : "Some startup resources failed to load."}
              </p>
              <div className="flex w-full gap-2">
                <Button
                  type="button"
                  size="sm"
                  className="h-11 flex-1 rounded-xl text-xs font-semibold"
                  onClick={handleRetry}
                >
                  Retry
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-11 flex-1 rounded-xl text-xs font-medium"
                  onClick={continueAnyway}
                >
                  Continue
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 3. Bottom architectural footer */}
      <footer
        className={cn(
          "flex w-full max-w-[390px] items-center justify-between border-t border-border/50 pt-3 pb-1 text-[10px] font-medium uppercase tracking-[0.16em] text-text/45",
          !reducedMotion && "transition-[opacity,transform] duration-200 ease-out",
          contentFading ? "opacity-0 -translate-y-1.5" : "opacity-100 translate-y-0",
        )}
      >
        <span>Strength</span>
        <span className="tabular-nums">Offline Engine</span>
      </footer>
    </div>
  );
}
