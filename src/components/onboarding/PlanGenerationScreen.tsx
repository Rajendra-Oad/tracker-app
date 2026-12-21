import { useCallback, useEffect, useRef, useState } from "react";
import { CircleCheckIcon, CircleDotIcon, CircleIcon, RouteIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace";

const STEPS = [
  "Reading your goals",
  "Shaping your routine",
  "Choosing your exercises",
  "Balancing your week",
  "Finishing your plan",
];

export function PlanGenerationScreen({ onFinished }: { onFinished: () => void }) {
  const [completed, setCompleted] = useState(0);
  const [phase, setPhase] = useState<"building" | "reveal">("building");
  const rootRef = useRef<HTMLElement | null>(null);
  const heroRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const stepsRef = useRef<HTMLDivElement | null>(null);
  const finishedRef = useRef(false);

  const finishNow = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onFinished();
  }, [onFinished]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCompleted((value) => {
        if (value >= STEPS.length) {
          window.clearInterval(timer);
          return value;
        }
        return value + 1;
      });
    }, 520);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (completed !== STEPS.length) return undefined;
    const timer = window.setTimeout(() => setPhase("reveal"), 360);
    return () => window.clearTimeout(timer);
  }, [completed]);

  useEffect(() => {
    if (!stepsRef.current) return undefined;
    const activeIndex = Math.min(completed, STEPS.length - 1);
    const row = stepsRef.current.children[activeIndex] as HTMLElement | undefined;
    if (!row || typeof row.animate !== "function") return undefined;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const anim = row.animate(
      [
        {
          opacity: reducedMotion ? 1 : 0.4,
          transform: reducedMotion ? "none" : "translateY(8px) scale(0.985)",
        },
        { opacity: 1, transform: "translateY(0) scale(1)" },
      ],
      {
        duration: reducedMotion ? 10 : 420,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        fill: "forwards",
      },
    );
    return () => {
      anim.cancel();
    };
  }, [completed]);

  useEffect(() => {
    if (phase !== "reveal") return undefined;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) {
      const doneTimer = window.setTimeout(finishNow, 180);
      return () => window.clearTimeout(doneTimer);
    }

    const anims: Animation[] = [];
    const timers: number[] = [];

    if (contentRef.current?.animate) {
      anims.push(
        contentRef.current.animate(
          [
            { opacity: 1, transform: "translateY(0) scale(1)" },
            { opacity: 0, transform: "translateY(-12px) scale(0.98)" },
          ],
          { duration: 340, easing: "ease-in-out", fill: "forwards" },
        ),
      );
    }

    timers.push(
      window.setTimeout(() => {
        if (heroRef.current?.animate) {
          anims.push(
            heroRef.current.animate(
              [
                { opacity: 0, transform: "scale(0.92)" },
                { opacity: 1, transform: "scale(1)" },
              ],
              { duration: 440, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards" },
            ),
          );
        }
      }, 280),
    );

    timers.push(
      window.setTimeout(() => {
        if (rootRef.current?.animate) {
          const outAnim = rootRef.current.animate(
            [
              { opacity: 1, transform: "scale(1)" },
              { opacity: 0, transform: "scale(1.06)" },
            ],
            { duration: 480, easing: "ease-in-out", fill: "forwards" },
          );
          anims.push(outAnim);
          outAnim.onfinish = finishNow;
        } else {
          finishNow();
        }
      }, 980),
    );

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      anims.forEach((a) => a.cancel());
    };
  }, [phase, finishNow]);

  const isStreaming = completed < STEPS.length;

  return (
    <main
      ref={rootRef}
      className={`plan-generation ${phase === "reveal" ? "is-ready" : ""}`}
      aria-live="polite"
    >
      <div ref={contentRef} className="plan-generation-content" aria-hidden={phase === "reveal"}>
        <span className="plan-generation-kicker">Personalized for you</span>
        <h1>Creating your plan</h1>
        <div
          className="mx-auto mt-3 w-fit max-w-full text-left"
          aria-label="Plan creation progress"
        >
          <Trace>
            <TraceCollapsible defaultOpen>
              <TraceCollapsibleTrigger>
                <TraceLine status={isStreaming ? "running" : undefined}>
                  <TraceIcon>
                    <RouteIcon />
                  </TraceIcon>
                  <TraceTitle>Plan: build your routine</TraceTitle>
                  <TraceDescription>
                    {completed} of {STEPS.length} done
                  </TraceDescription>
                </TraceLine>
              </TraceCollapsibleTrigger>
              <TraceCollapsibleContent>
                <Trace ref={stepsRef}>
                  {STEPS.map((step, index) => {
                    const isDone = index < completed;
                    const isRunning = index === completed;
                    const status = isRunning ? "running" : isDone ? undefined : "pending";

                    return (
                      <TraceLine
                        key={step}
                        status={status}
                        className={isDone ? "text-foreground" : undefined}
                      >
                        <TraceIcon>
                          {isDone ? (
                            <CircleCheckIcon />
                          ) : isRunning ? (
                            <CircleDotIcon />
                          ) : (
                            <CircleIcon />
                          )}
                        </TraceIcon>
                        <TraceTitle>{step}</TraceTitle>
                      </TraceLine>
                    );
                  })}
                </Trace>
              </TraceCollapsibleContent>
            </TraceCollapsible>
          </Trace>
        </div>
        <div className="mt-5 flex justify-center">
          <Button
            type="button"
            variant="ghost"
            className="h-11 rounded-xl px-5 text-xs font-medium text-muted-foreground"
            onClick={finishNow}
          >
            Skip
          </Button>
        </div>
      </div>
      <div ref={heroRef} className="plan-generation-hero" aria-hidden={phase !== "reveal"}>
        <div className="plan-generation-brand">PREZIV</div>
      </div>
    </main>
  );
}
