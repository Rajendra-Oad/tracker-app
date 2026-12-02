import { useCallback, useEffect, useRef, useState } from "react";
import gsap from "gsap";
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
    const row = stepsRef.current.children[activeIndex];
    if (!row) return undefined;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tween = gsap.fromTo(
      row,
      {
        opacity: reducedMotion ? 1 : 0.4,
        y: reducedMotion ? 0 : 8,
        scale: reducedMotion ? 1 : 0.985,
      },
      { opacity: 1, y: 0, scale: 1, duration: reducedMotion ? 0.01 : 0.42, ease: "power3.out" },
    );
    return () => {
      tween.kill();
    };
  }, [completed]);

  useEffect(() => {
    if (phase !== "reveal") return undefined;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) {
      const doneTimer = window.setTimeout(finishNow, 180);
      return () => window.clearTimeout(doneTimer);
    }

    const tl = gsap.timeline({ onComplete: finishNow });

    tl.to(contentRef.current, {
      opacity: 0,
      y: -12,
      scale: 0.98,
      duration: 0.34,
      ease: "power2.inOut",
    })
      .fromTo(
        heroRef.current,
        { opacity: 0, scale: 0.92 },
        { opacity: 1, scale: 1, duration: 0.44, ease: "power3.out" },
        "-=0.06",
      )
      .to({}, { duration: 0.26 })
      .to(rootRef.current, { opacity: 0, scale: 1.06, duration: 0.48, ease: "power3.inOut" });

    return () => {
      tl.kill();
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
        <div className="plan-generation-brand">HTF</div>
      </div>
    </main>
  );
}
