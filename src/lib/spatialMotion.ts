import { flushSync } from "react-dom";

export type SpatialDirection = "forward" | "back";

type Source = { key: string; scroll: number };
const origins = new Map<string, Source>();
let sequence = 0;

function screen() {
  return document.querySelector<HTMLElement>(
    ".mobile-player-shell, .mobile-flow-shell, .app-tab-panel",
  );
}

export function runSpatialTransition(update: () => void, direction: SpatialDirection): void {
  if (typeof document === "undefined") return update();
  const root = document.documentElement;
  const token = ++sequence;
  const previous = screen();
  const before = previous?.classList.item(0) ?? "";
  const eventTarget = window.event?.target;
  const trigger =
    eventTarget instanceof Element ? eventTarget.closest<HTMLElement>("[data-origin]") : null;
  const back = direction === "back";
  const source = back ? origins.get(before) : undefined;
  const old = back && source ? previous : trigger;
  const scroll = previous?.matches(".mobile-flow-shell") ? previous.scrollTop : window.scrollY;
  let next: HTMLElement | null = null;
  const clean = () => {
    if (token !== sequence) return;
    root.removeAttribute("data-spatial-direction");
    old?.style.removeProperty("view-transition-name");
    next?.style.removeProperty("view-transition-name");
  };
  const animate =
    !!document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches;
  const commit = async () => {
    flushSync(update);
    if (!old) return;
    // Lazy routes can briefly show the Suspense fallback.
    for (let frame = 0; frame < 12 && (!screen() || screen() === previous); frame++) {
      await new Promise(requestAnimationFrame);
      if (token !== sequence) return;
    }
    const current = screen();
    if (!current || current === previous) return;
    if (source) {
      next = current.querySelector<HTMLElement>(`[data-origin="${CSS.escape(source.key)}"]`);
      if (current.matches(".mobile-flow-shell")) current.scrollTop = source.scroll;
      else window.scrollTo(0, source.scroll);
    } else if (trigger?.dataset.origin) {
      origins.set(current.classList.item(0) ?? "", { key: trigger.dataset.origin, scroll });
      next = current;
    }
    if (animate && next) next.style.viewTransitionName = "workout-card";
  };
  if (!animate) {
    void commit();
    return;
  }
  document
    .querySelectorAll<HTMLElement>('[style*="workout-card"]')
    .forEach((el) => el.style.removeProperty("view-transition-name"));
  root.dataset.spatialDirection = direction;
  if (old) old.style.viewTransitionName = "workout-card";
  const transition = document.startViewTransition(commit);
  void transition.finished.then(clean, clean);
}
