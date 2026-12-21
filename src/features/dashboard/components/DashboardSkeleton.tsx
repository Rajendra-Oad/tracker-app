import { cn } from "@/lib/utils";

function SkeletonBlock({ className }: { className?: string }) {
  return <div data-slot="skeleton" className={cn("rounded-md bg-muted", className)} />;
}

export function DashboardSkeletonContent() {
  return (
    <>
      <header className="flex items-center justify-between gap-3 pb-4">
        <div className="flex items-center gap-3">
          <SkeletonBlock className="size-10 shrink-0 rounded-full" />
          <div className="grid gap-1.5">
            <SkeletonBlock className="h-3.5 w-24" />
            <SkeletonBlock className="h-5 w-36" />
          </div>
        </div>
        <SkeletonBlock className="h-9 w-28 rounded-[10px]" />
      </header>

      <div className="mobile-dashboard">
        <section className="mobile-week-card" aria-hidden="true">
          <div className="mobile-week-stats">
            <div>
              <SkeletonBlock className="h-3 w-28" />
              <SkeletonBlock className="h-8 w-24" />
            </div>
            <div>
              <SkeletonBlock className="h-3 w-10" />
              <SkeletonBlock className="h-8 w-12" />
            </div>
            <div>
              <SkeletonBlock className="h-3 w-12" />
              <SkeletonBlock className="h-8 w-16" />
            </div>
          </div>

          <div className="mobile-week-days mt-4 grid grid-cols-7 gap-2">
            {Array.from({ length: 7 }).map((_, index) => (
              <SkeletonBlock key={index} className="h-14 w-full rounded-xl" />
            ))}
          </div>

          <div className="mobile-muscle-mix mt-5 grid gap-2.5">
            <div className="flex items-center justify-between">
              <SkeletonBlock className="h-4 w-24" />
              <SkeletonBlock className="h-3.5 w-16" />
            </div>
            <SkeletonBlock className="h-2.5 w-full rounded-full" />
          </div>
        </section>

        <section className="mobile-week-plan grid gap-3" aria-hidden="true">
          <div className="flex items-center justify-between">
            <SkeletonBlock className="h-5 w-28" />
            <SkeletonBlock className="h-4 w-16" />
          </div>
          <SkeletonBlock className="h-20 w-full rounded-[18px]" />
        </section>

        <section className="mobile-body-parts grid gap-3" aria-hidden="true">
          <SkeletonBlock className="h-5 w-24" />
          <div className="mobile-body-part-list grid gap-2.5">
            {Array.from({ length: 6 }).map((_, index) => (
              <div
                key={index}
                className="flex items-center justify-between rounded-[18px] border border-border bg-surface px-4 py-3.5"
              >
                <div className="grid gap-1.5">
                  <SkeletonBlock className="h-4 w-24" />
                  <SkeletonBlock className="h-3 w-full max-w-36 min-w-0" />
                </div>
                <SkeletonBlock className="size-4 rounded-sm" />
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
