import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  LOADING_STAGE_LABELS,
  loadStartupAsset,
  type LoadingStageId,
  type StartupAssetItem,
} from "../data/assetManifest";

export interface FailedAssetInfo {
  id: string;
  label: string;
  critical: boolean;
  error: string;
}

export type PreloaderStatus = "loading" | "error" | "ready";

export interface UseAssetPreloaderOptions {
  manifest: StartupAssetItem[];
  minDisplayMs?: number;
  reducedMotion?: boolean;
  loadAsset?: (item: StartupAssetItem, signal?: AbortSignal) => Promise<void>;
}

export interface UseAssetPreloaderResult {
  status: PreloaderStatus;
  progress: number;
  isIndeterminate: boolean;
  loadedCount: number;
  totalCount: number;
  stage: LoadingStageId;
  stageMessage: string;
  failedAssets: FailedAssetInfo[];
  hasCriticalFailure: boolean;
  retry: () => void;
  continueAnyway: () => void;
}

const STAGE_ORDER: LoadingStageId[] = [
  "experience",
  "interface",
  "workout-data",
  "visual-assets",
  "finalizing",
];

function pickActiveStage(manifest: StartupAssetItem[], pendingIds: Set<string>): LoadingStageId {
  if (pendingIds.size === 0) return "finalizing";
  for (const stage of STAGE_ORDER) {
    if (manifest.some((item) => item.stage === stage && pendingIds.has(item.id))) {
      return stage;
    }
  }
  return "finalizing";
}

export function useAssetPreloader({
  manifest,
  minDisplayMs = 150,
  reducedMotion = false,
  loadAsset = loadStartupAsset,
}: UseAssetPreloaderOptions): UseAssetPreloaderResult {
  const [runId, setRunId] = useState(0);
  const [status, setStatus] = useState<PreloaderStatus>("loading");
  const [loadedCount, setLoadedCount] = useState(0);
  const [loadedWeight, setLoadedWeight] = useState(0);
  const [stage, setStage] = useState<LoadingStageId>("experience");
  const [isIndeterminate, setIsIndeterminate] = useState(true);
  const [failedAssets, setFailedAssets] = useState<FailedAssetInfo[]>([]);

  const abortRef = useRef<AbortController | null>(null);
  const minDelayTimerRef = useRef<number | null>(null);

  const totalCount = manifest.length;
  const totalWeight = useMemo(
    () => manifest.reduce((sum, item) => sum + (item.weight ?? 1), 0),
    [manifest],
  );
  const effectiveMinDisplayMs = reducedMotion ? 0 : minDisplayMs;

  const clearTimers = useCallback(() => {
    if (minDelayTimerRef.current !== null) {
      window.clearTimeout(minDelayTimerRef.current);
      minDelayTimerRef.current = null;
    }
  }, []);

  const retry = useCallback(() => {
    clearTimers();
    abortRef.current?.abort();
    setStatus("loading");
    setFailedAssets([]);
    setStage("experience");
    setIsIndeterminate(true);
    setRunId((n) => n + 1);
  }, [clearTimers]);

  const continueAnyway = useCallback(() => {
    clearTimers();
    abortRef.current?.abort();
    setStage("finalizing");
    setIsIndeterminate(false);
    setStatus("ready");
  }, [clearTimers]);

  useEffect(() => {
    const controller = new AbortController();
    abortRef.current = controller;
    const startedAt = performance.now();

    if (manifest.length === 0) {
      setLoadedCount(0);
      setIsIndeterminate(true);
      setStage("finalizing");
      minDelayTimerRef.current = window.setTimeout(() => {
        if (!controller.signal.aborted) {
          setIsIndeterminate(false);
          setStatus("ready");
        }
      }, effectiveMinDisplayMs);

      return () => {
        controller.abort();
        clearTimers();
      };
    }

    const pendingIds = new Set(manifest.map((item) => item.id));
    let succeeded = 0;
    let accumulatedWeight = 0;
    const failures: FailedAssetInfo[] = [];

    setStatus("loading");
    setLoadedCount(0);
    setLoadedWeight(0);
    setFailedAssets([]);
    setIsIndeterminate(true);
    setStage(pickActiveStage(manifest, pendingIds));

    let settled = false;

    const tasks = manifest.map((item) =>
      loadAsset(item, controller.signal)
        .then(() => {
          if (controller.signal.aborted || settled) return;
          succeeded += 1;
          accumulatedWeight += item.weight ?? 1;
          pendingIds.delete(item.id);
          setLoadedCount(succeeded);
          setLoadedWeight(accumulatedWeight);
          setIsIndeterminate(false);
          setStage(pickActiveStage(manifest, pendingIds));
        })
        .catch((err: unknown) => {
          if (controller.signal.aborted || settled) return;
          if (err instanceof DOMException && err.name === "AbortError") return;
          pendingIds.delete(item.id);
          const message = err instanceof Error ? err.message : "Asset failed to load";
          const failure: FailedAssetInfo = {
            id: item.id,
            label: item.label,
            critical: item.critical,
            error: message,
          };
          failures.push(failure);
          setFailedAssets([...failures]);
          setIsIndeterminate(false);
          setStage(pickActiveStage(manifest, pendingIds));
        }),
    );

    Promise.all(tasks).then(() => {
      if (controller.signal.aborted || settled) return;
      settled = true;

      const hasCritical = failures.some((f) => f.critical);
      if (hasCritical) {
        setStatus("error");
        return;
      }

      setStage("finalizing");
      const elapsed = performance.now() - startedAt;
      const remaining = Math.max(0, effectiveMinDisplayMs - elapsed);

      if (remaining === 0) {
        setStatus("ready");
      } else {
        minDelayTimerRef.current = window.setTimeout(() => {
          if (!controller.signal.aborted) {
            setStatus("ready");
          }
        }, remaining);
      }
    });

    return () => {
      settled = true;
      controller.abort();
      clearTimers();
    };
  }, [manifest, effectiveMinDisplayMs, loadAsset, clearTimers, runId]);

  const hasCriticalFailure = useMemo(
    () => failedAssets.some((item) => item.critical),
    [failedAssets],
  );

  const progress = useMemo(() => {
    if (status === "ready") return 1;
    if (totalWeight <= 0) return 0;
    return Math.min(1, Math.max(0, loadedWeight / totalWeight));
  }, [loadedWeight, status, totalWeight]);

  const stageMessage = useMemo(() => {
    if (status === "error") {
      return "Unable to load required assets";
    }
    if (status === "ready") {
      return "Ready";
    }
    return LOADING_STAGE_LABELS[stage];
  }, [stage, status]);

  return {
    status,
    progress,
    isIndeterminate,
    loadedCount,
    totalCount,
    stage,
    stageMessage,
    failedAssets,
    hasCriticalFailure,
    retry,
    continueAnyway,
  };
}
