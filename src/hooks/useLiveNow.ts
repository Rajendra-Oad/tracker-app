import { useEffect, useState } from "react";

/** Subscribes to current epoch ms only while active, keeping timer ticks local to the caller. */
export function useLiveNow(active: boolean, intervalMs: number = 1000): number {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!active) return undefined;
    const syncClock = () => setNowMs(Date.now());
    syncClock();
    const timer = window.setInterval(syncClock, intervalMs);
    const onVisibility = () => {
      if (document.visibilityState !== "hidden") syncClock();
    };
    window.addEventListener("focus", syncClock);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", syncClock);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [active, intervalMs]);

  return nowMs;
}
