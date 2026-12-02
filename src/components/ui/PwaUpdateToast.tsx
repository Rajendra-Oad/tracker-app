/// <reference types="vite-plugin-pwa/client" />
import { useEffect, useRef, useState } from "react";
import { Button } from "./button";

export function PwaUpdateToast() {
  const [needRefresh, setNeedRefresh] = useState(false);
  const updateSwRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);

  useEffect(() => {
    if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return undefined;
    let active = true;

    void import("virtual:pwa-register")
      .then(({ registerSW }) => {
        if (!active) return;
        const updateSW = registerSW({
          onNeedRefresh() {
            if (active) setNeedRefresh(true);
          },
        });
        updateSwRef.current = updateSW;
      })
      .catch(() => {
        // Ignore if PWA virtual module is unavailable (e.g. test mode)
      });

    return () => {
      active = false;
    };
  }, []);

  if (!needRefresh) return null;

  return (
    <div
      className="fixed inset-x-4 bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl border border-border bg-card/95 px-4 py-2.5 shadow-lg backdrop-blur-md"
      role="status"
      aria-live="polite"
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-foreground">Update available</p>
        <p className="text-xs text-muted-foreground">Reload when you&apos;re ready to update.</p>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-11 rounded-xl px-3 text-xs font-medium"
          onClick={() => setNeedRefresh(false)}
        >
          Later
        </Button>
        <Button
          type="button"
          size="sm"
          className="h-11 rounded-xl px-3.5 text-xs font-semibold"
          onClick={() => {
            setNeedRefresh(false);
            void updateSwRef.current?.(true);
          }}
        >
          Update
        </Button>
      </div>
    </div>
  );
}
