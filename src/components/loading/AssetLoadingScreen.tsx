import { useEffect, useMemo, useState } from "react";
import { Button } from "../ui/button";
import { buildStartupAssetManifest } from "../../data/assetManifest";
import { useAssetPreloader } from "../../hooks/useAssetPreloader";
import { PrezivBrandReveal } from "../brand/PrezivBrandReveal";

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
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined;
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
  const manifest = useMemo(
    () => buildStartupAssetManifest({ hasProfile, initialTab }),
    [hasProfile, initialTab],
  );

  const { status, failedAssets, retry, continueAnyway } = useAssetPreloader({
    manifest,
    minDisplayMs: 0,
    reducedMotion,
  });

  const criticalFailures = failedAssets.filter((item) => item.critical);
  return (
    <div role="status" aria-live="polite" aria-label="Loading PREZIV">
      <PrezivBrandReveal
        isReady={status === "ready"}
        reducedMotion={reducedMotion}
        onComplete={onComplete}
      />
      {status === "error" && (
        <div className="fixed inset-x-6 bottom-8 z-[130] mx-auto flex max-w-[390px] flex-col items-center gap-3 rounded-[28px] border border-[#eeede733] bg-[#1a1a1a] p-4 text-center text-[#eeede7] shadow-2xl">
          <p className="text-xs leading-relaxed text-[#eeede7bb]">
            {criticalFailures.length > 0
              ? `Could not load ${criticalFailures.map((item) => item.label.toLowerCase()).join(", ")}.`
              : "Some startup resources failed to load."}
          </p>
          <div className="flex w-full gap-2">
            <Button type="button" size="sm" className="h-11 flex-1 rounded-xl" onClick={retry}>
              Retry
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-11 flex-1 rounded-xl border-[#eeede733] bg-transparent text-[#eeede7]"
              onClick={continueAnyway}
            >
              Continue
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
