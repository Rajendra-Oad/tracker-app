import { useEffect, useState, useId } from "react";
import "./preziv-brand.css";

const P_PATH = "M0 0H72L96 24V57L72 81H26V112H0ZM26 25V56H62L70 48V33L62 25Z";
const V_PATH = "M98 0H126L80 112H52Z";

type Props = { isReady: boolean; reducedMotion: boolean; onComplete?: () => void };

export function PrezivBrandReveal({ isReady, reducedMotion, onComplete }: Props) {
  const id = useId();
  const [hidden, setHidden] = useState(document.hidden);
  useEffect(() => {
    const change = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", change);
    return () => document.removeEventListener("visibilitychange", change);
  }, []);
  useEffect(() => {
    if (isReady && reducedMotion) onComplete?.();
  }, [isReady, reducedMotion, onComplete]);

  return (
    <div
      className="pv-stage"
      data-ready={isReady}
      data-hidden={hidden}
      data-static={reducedMotion}
      data-exit={Boolean(onComplete && isReady)}
      onAnimationEnd={(event) => {
        if (event.animationName === "pv-exit") onComplete?.();
      }}
    >
      <svg
        viewBox="0 -16 379 112"
        role="img"
        aria-label="PREZIV"
        fill="currentColor"
        fillRule="evenodd"
      >
        <defs>
          <clipPath id={id}>
            <rect className="pv-mask" x="70" width="235" height="80" />
          </clipPath>
        </defs>
        <g className="pv-pulse">
          <g className="pv-left">
            <g className="pv-old">
              <path transform="translate(0 -16)" d={P_PATH} />
            </g>
            <path
              className="pv-new"
              d="M0 0H48L62 14V43L48 57H16V80H0ZM16 15V42H43L46 39V18L43 15Z"
            />
          </g>
          <g className="pv-right">
            <g className="pv-old">
              <path transform="translate(253 -16)" d={V_PATH} />
            </g>
            <path
              className="pv-new"
              transform="translate(311 0)"
              d="M0 0H18L34 57L50 0H68L44 80H24Z"
            />
          </g>
        </g>
        <g className="pv-inside" clipPath={`url(#${id})`}>
          <path
            transform="translate(72 0)"
            d="M0 0H48L62 14V39L48 53L65 80H46L29 54H16V80H0ZM16 15V39H43L46 36V18L43 15Z"
          />
          <path transform="translate(146 0)" d="M0 0H58V15H16V32H51V47H16V65H58V80H0Z" />
          <path transform="translate(214 0)" d="M0 0H60V14L20 65H60V80H0V66L40 15H0Z" />
          <path transform="translate(284 0)" d="M0 0H17V80H0Z" />
        </g>
      </svg>
    </div>
  );
}

export function BrandPreview() {
  const [run, replay] = useState(0);
  return (
    <button type="button" aria-label="Replay PREZIV" onClick={() => replay(run + 1)}>
      <PrezivBrandReveal
        key={run}
        isReady
        reducedMotion={matchMedia("(prefers-reduced-motion: reduce)").matches}
      />
    </button>
  );
}
