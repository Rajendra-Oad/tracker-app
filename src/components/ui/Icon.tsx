import { useEffect, useRef, useState } from "react";
import {
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Dumbbell,
  Ellipsis,
  Info,
  Moon,
  Pause,
  Play,
  Plus,
  Search,
  Smartphone,
  SquareCheck,
  Sun,
  Trash2,
  TrendingUp,
  User,
  X,
} from "lucide";
import { MorphIcon, type IconNode, type MorphOptions, type SpringPreset } from "morphicons/react";

export type IconName =
  | "dumbbell"
  | "checks"
  | "calendar"
  | "info"
  | "trend"
  | "play"
  | "pause"
  | "left"
  | "right"
  | "user"
  | "close"
  | "check"
  | "plus"
  | "search"
  | "trash"
  | "down"
  | "more"
  | "slow"
  | "phone"
  | "sun"
  | "moon";

export type IconWeight = "Linear" | "Bold";

const LUCIDE_ICONS: Record<IconName, IconNode> = {
  dumbbell: Dumbbell,
  checks: SquareCheck,
  calendar: Calendar,
  info: Info,
  trend: TrendingUp,
  play: Play,
  pause: Pause,
  left: ChevronLeft,
  right: ChevronRight,
  user: User,
  close: X,
  check: Check,
  plus: Plus,
  search: Search,
  trash: Trash2,
  down: ChevronDown,
  more: Ellipsis,
  slow: Clock,
  phone: Smartphone,
  sun: Sun,
  moon: Moon,
};

export function Icon({
  name,
  size = 20,
  weight = "Linear",
  spring = "snappy",
  strokeWidth,
  className,
}: {
  name: IconName;
  size?: number;
  weight?: IconWeight;
  filled?: boolean;
  spring?: SpringPreset | MorphOptions;
  strokeWidth?: number;
  className?: string;
}) {
  const baseNode = LUCIDE_ICONS[name];
  const [pressed, setPressed] = useState(false);
  const [pulseCount, setPulseCount] = useState(0);
  const lastClickRef = useRef(0);
  const pulseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
    };
  }, []);

  if (!baseNode) return null;

  // Dynamically tighten spring and stroke speed on rapid clicks, defaulting to snappy
  const dynamicSpring: SpringPreset | MorphOptions =
    pulseCount > 1 && spring === "snappy" ? { stiffness: 520, damping: 28 } : spring;

  const computedStrokeWidth = strokeWidth ?? (pressed ? 2.35 : weight === "Bold" ? 2.15 : 1.75);

  return (
    <span
      className={className ? `app-icon ${className}` : "app-icon"}
      data-weight={weight}
      aria-hidden="true"
      onPointerDown={() => {
        const now = performance.now();
        const rapid = now - lastClickRef.current < 320;
        lastClickRef.current = now;
        setPressed(true);
        setPulseCount((c) => (rapid ? c + 1 : 1));
        if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
        pulseTimerRef.current = window.setTimeout(() => {
          setPressed(false);
          setPulseCount(0);
        }, 180);
      }}
      onPointerUp={() => setPressed(false)}
      onPointerCancel={() => setPressed(false)}
      onPointerLeave={() => setPressed(false)}
    >
      <MorphIcon
        icon={baseNode}
        size={size}
        color="currentColor"
        strokeWidth={computedStrokeWidth}
        spring={dynamicSpring}
        reducedMotion="user"
        style={{
          transition: "stroke-width 150ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      />
    </span>
  );
}
