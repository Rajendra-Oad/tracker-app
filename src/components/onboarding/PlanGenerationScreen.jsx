import { useEffect, useRef, useState } from "react";
import gsap from "gsap";

const STEPS = [
  "Reading your goals",
  "Shaping your routine",
  "Choosing your exercises",
  "Balancing your week",
  "Finishing your plan",
];

function StepCheckIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path
        d="M2.5 6.2 4.9 8.6 9.5 3.6"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function PlanGenerationScreen({ onFinished }) {
  const [completed, setCompleted] = useState(0);
  const [phase, setPhase] = useState("building");
  const rootRef = useRef(null);
  const heroRef = useRef(null);
  const contentRef = useRef(null);
  const stepsRef = useRef(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCompleted((value) => {
        if (value >= STEPS.length) {
          window.clearInterval(timer);
          return value;
        }
        return value + 1;
      });
    }, 560);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (completed !== STEPS.length) return undefined;
    const timer = window.setTimeout(() => setPhase("reveal"), 240);
    return () => window.clearTimeout(timer);
  }, [completed]);

  useEffect(() => {
    if (!completed || !stepsRef.current) return undefined;
    const row = stepsRef.current.children[completed - 1];
    if (!row) return undefined;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tween = gsap.fromTo(
      row,
      { opacity: reducedMotion ? 1 : 0.35, y: reducedMotion ? 0 : 8 },
      { opacity: 1, y: 0, duration: reducedMotion ? 0.01 : 0.36, ease: "power3.out" },
    );
    return () => tween.kill();
  }, [completed]);

  useEffect(() => {
    if (phase !== "reveal") return undefined;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) {
      const doneTimer = window.setTimeout(onFinished, 180);
      return () => window.clearTimeout(doneTimer);
    }

    const tl = gsap.timeline({ onComplete: onFinished });

    tl.to(contentRef.current, { opacity: 0, y: -12, scale: 0.98, duration: 0.34, ease: "power2.inOut" })
      .fromTo(
        heroRef.current,
        { opacity: 0, scale: 0.92 },
        { opacity: 1, scale: 1, duration: 0.44, ease: "power3.out" },
        "-=0.06",
      )
      .to({}, { duration: 0.38 })
      .to(rootRef.current, { opacity: 0, scale: 1.06, duration: 0.48, ease: "power3.inOut" });

    return () => tl.kill();
  }, [phase, onFinished]);

  return (
    <main ref={rootRef} className={`plan-generation ${phase === "reveal" ? "is-ready" : ""}`} aria-live="polite">
      <div ref={contentRef} className="plan-generation-content" aria-hidden={phase === "reveal"}>
        <span className="plan-generation-kicker">Personalized for you</span>
        <h1>Creating your plan</h1>
        <div ref={stepsRef} className="plan-generation-steps" aria-label="Plan creation progress">
          {STEPS.map((step, index) => (
            <div className={index < completed ? "done" : index === completed ? "active" : "pending"} key={step}>
              <i aria-hidden="true">{index < completed ? <StepCheckIcon /> : null}</i>
              <span>{step}</span>
            </div>
          ))}
        </div>
      </div>
      <div ref={heroRef} className="plan-generation-hero" aria-hidden={phase !== "reveal"}>
        <div className="plan-generation-brand">HTF</div>
      </div>
    </main>
  );
}
