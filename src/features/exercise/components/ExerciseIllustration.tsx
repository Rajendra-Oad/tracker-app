import { memo, useLayoutEffect, useRef, useState } from "react";
import type { ExerciseMediaEntry } from "../../../data/exerciseMedia";
import type { Exercise } from "../../../types";

/**
 * Dedicated 2D movement guide & fallback stage:
 * - Renders a drop-in 2D image/animated WebP/GIF when `media.imageUrl` is configured and loads cleanly.
 * - Falls back to a monochrome vector figure for instant guidance
 *   both when no 3D `.glb` exists yet and while a 3D `.glb` is loading.
 */
const ILLUSTRATION_GROUPS: Record<string, string> = {
  "pull-ups": "pull",
  "table-rows": "row",
  "chair-dips": "dip",
  "bench-press": "press",
  "bicep-curls": "curl",
  "tricep-extensions": "extension",
  "shoulder-press": "overhead",
  "lateral-raises": "lateral",
  squats: "squat",
  "split-squats": "lunge",
  lunges: "lunge",
  deadlifts: "hinge",
  "calf-raises": "calf",
  "leg-extensions": "legext",
  plank: "plank",
  crunches: "crunch",
  "leg-raises": "legraise",
  "russian-twists": "twist",
};

// Side view. The trunk pivots at the feet and the two arm segments meet at
// the elbow while the hand stays planted on the selected support.
const PushUpGuide = memo(function PushUpGuide({
  variation,
  playing,
}: {
  variation?: string;
  playing: boolean;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const wall = variation === "Wall push-ups";
  const table = variation === "Hands on table edge";
  const [footX, footY, handX, handY, start, end] = wall
    ? [130, 170, 25, 72, 65, 50]
    : table
      ? [170, 160, 40, 106, 45, 30]
      : [165, 144, 55, 144, 26, 10];
  const poses = Array.from({ length: 33 }, (_, i) => {
    const angle = start + ((end - start) * (1 - Math.cos((Math.PI * i) / 16))) / 2;
    const radians = (angle * Math.PI) / 180;
    const x = footX - 122 * Math.cos(radians);
    const y = footY - 122 * Math.sin(radians);
    const dx = handX - x;
    const dy = handY - y;
    const bend = Math.sqrt(Math.max(0, 28 ** 2 / (dx ** 2 + dy ** 2) - 0.25));
    const elbowX = (x + handX) / 2 + dy * bend;
    const elbowY = (y + handY) / 2 - dx * bend;
    return { angle, arm: `M${x} ${y} L${elbowX} ${elbowY} L${handX} ${handY}` };
  });
  useLayoutEffect(() => {
    const guide = svg.current;
    if (!guide) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      if (playing && !reduced.matches) guide.unpauseAnimations();
      else guide.pauseAnimations();
    };
    sync();
    reduced.addEventListener("change", sync);
    return () => reduced.removeEventListener("change", sync);
  }, [playing]);

  return (
    <svg ref={svg} viewBox="0 0 200 200" width="200" height="200" aria-hidden="true">
      <circle cx="100" cy="100" r="82" className="illus-orbit" />
      <path
        className="illus-prop"
        d={wall ? "M25 25 V174 H155" : table ? "M22 106 H52 V164 H182" : "M25 148 H180"}
      />
      <g transform={`translate(${footX} ${footY})`}>
        <g transform={`rotate(${start})`}>
          <animateTransform
            attributeName="transform"
            type="rotate"
            dur="2.1s"
            repeatCount="indefinite"
            values={poses.map((pose) => pose.angle).join(";")}
          />
          <path className="illus-limb-strong" d="M0 0 H-128" />
          <circle cx="-141" cy="0" r="10" className="illus-joint-fill" />
        </g>
      </g>
      <path className="illus-limb" strokeLinejoin="round" d={poses[0].arm}>
        <animate
          attributeName="d"
          dur="2.1s"
          repeatCount="indefinite"
          values={poses.map((pose) => pose.arm).join(";")}
        />
      </path>
      <circle cx={handX} cy={handY} r="4" className="illus-joint" />
      <circle cx={footX} cy={footY} r="4" className="illus-joint" />
    </svg>
  );
});

function renderFigure(group: string) {
  switch (group) {
    case "pull":
    case "row":
      return (
        <>
          <line x1="24" y1="36" x2="176" y2="36" className="illus-prop" />
          <g className="illus-mover illus-mover-y">
            <circle cx="100" cy="70" r="10" className="illus-joint-fill" />
            <path d="M72 36 L88 78 L112 78 L128 36" className="illus-limb" />
            <line x1="100" y1="80" x2="100" y2="128" className="illus-limb-strong" />
            <path d="M88 128 L86 168 M112 128 L114 168" className="illus-limb" />
          </g>
        </>
      );
    case "dip":
    case "press":
      return (
        <>
          <rect x="34" y="138" width="132" height="10" rx="5" className="illus-prop" />
          <g className="illus-mover illus-mover-y">
            <circle cx="72" cy="84" r="10" className="illus-joint-fill" />
            <line x1="80" y1="90" x2="138" y2="108" className="illus-limb-strong" />
            <path d="M88 94 L88 138 M124 104 L124 138" className="illus-limb" />
          </g>
        </>
      );
    case "squat":
    case "lunge":
    case "calf":
      return (
        <>
          <ellipse cx="100" cy="171" rx="46" ry="7" className="illus-shadow" />
          <g className="illus-mover illus-mover-y">
            <circle cx="100" cy="48" r="10" className="illus-joint-fill" />
            <line x1="100" y1="58" x2="100" y2="104" className="illus-limb-strong" />
            <path d="M100 68 L74 96 M100 68 L126 96" className="illus-limb" />
            <path d="M100 104 L78 136 L82 168 M100 104 L122 136 L118 168" className="illus-limb" />
          </g>
        </>
      );
    case "hinge":
      return (
        <>
          <ellipse cx="98" cy="171" rx="44" ry="7" className="illus-shadow" />
          <g className="illus-mover illus-mover-hinge">
            <circle cx="122" cy="64" r="10" className="illus-joint-fill" />
            <line x1="115" y1="72" x2="88" y2="110" className="illus-limb-strong" />
            <line x1="108" y1="80" x2="108" y2="132" className="illus-limb" />
          </g>
          <path d="M88 110 L92 168 M96 110 L102 168" className="illus-limb" />
        </>
      );
    case "curl":
    case "extension":
    case "overhead":
    case "lateral":
      return (
        <>
          <ellipse cx="100" cy="172" rx="42" ry="6" className="illus-shadow" />
          <circle cx="100" cy="50" r="10" className="illus-joint-fill" />
          <line x1="100" y1="60" x2="100" y2="114" className="illus-limb-strong" />
          <path d="M100 114 L88 170 M100 114 L112 170" className="illus-limb" />
          <g className="illus-mover illus-mover-y">
            <path d="M86 68 L62 56 M114 68 L138 56" className="illus-limb-strong" />
            <circle cx="62" cy="56" r="4.5" className="illus-joint" />
            <circle cx="138" cy="56" r="4.5" className="illus-joint" />
          </g>
        </>
      );
    case "plank":
    case "crunch":
    case "legraise":
    case "twist":
    default:
      return (
        <>
          <ellipse cx="104" cy="150" rx="64" ry="7" className="illus-shadow" />
          <g className="illus-mover illus-mover-plank">
            <circle cx="48" cy="96" r="9" className="illus-joint-fill" />
            <line x1="56" y1="100" x2="148" y2="118" className="illus-limb-strong" />
            <line x1="66" y1="103" x2="62" y2="146" className="illus-limb" />
            <line x1="148" y1="118" x2="156" y2="146" className="illus-limb" />
          </g>
        </>
      );
  }
}

export function ExerciseIllustration({
  exercise,
  playing,
  media = null,
  hideBadge = false,
}: {
  exercise?: Partial<Exercise> | null;
  playing: boolean;
  media?: ExerciseMediaEntry | null;
  hideBadge?: boolean;
}) {
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);
  const group = (exercise?.id && ILLUSTRATION_GROUPS[exercise.id]) || "squat";
  const imageUrl = media?.imageUrl || null;
  const showImage = Boolean(imageUrl && failedImageUrl !== imageUrl);

  return (
    <div
      className={`exercise-illustration ${playing ? "playing" : "paused"}`}
      aria-label={`${exercise?.name || "Exercise"} movement guide`}
    >
      {!hideBadge && exercise?.category && (
        <div className="exercise-illustration-badge inline-flex items-center">
          <span className="truncate">{exercise.category}</span>
        </div>
      )}
      {showImage && imageUrl ? (
        <div className="exercise-illustration-media">
          <img
            src={imageUrl}
            alt={`${exercise?.name || "Exercise"} form demonstration`}
            className="exercise-illustration-image"
            width={200}
            height={200}
            loading="lazy"
            onError={() => setFailedImageUrl(imageUrl)}
          />
        </div>
      ) : exercise?.id === "push-ups" ? (
        <PushUpGuide variation={exercise.variation} playing={playing} />
      ) : (
        <svg viewBox="0 0 200 200" width="200" height="200" aria-hidden="true">
          <circle cx="100" cy="100" r="82" className="illus-orbit" />
          {renderFigure(group)}
        </svg>
      )}
    </div>
  );
}
