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
  type LucideIcon,
} from "lucide-react";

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

const LUCIDE_ICONS: Record<IconName, LucideIcon> = {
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
  strokeWidth,
  className,
}: {
  name: IconName;
  size?: number;
  weight?: IconWeight;
  filled?: boolean;
  spring?: unknown;
  strokeWidth?: number;
  className?: string;
}) {
  const IconComponent = LUCIDE_ICONS[name];
  const [pressed, setPressed] = useState(false);
  const pulseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
    };
  }, []);

  if (!IconComponent) return null;

  const computedStrokeWidth = strokeWidth ?? (pressed ? 2.35 : weight === "Bold" ? 2.15 : 1.75);

  return (
    <span
      className={className ? `app-icon ${className}` : "app-icon"}
      data-weight={weight}
      aria-hidden="true"
      onPointerDown={() => {
        setPressed(true);
        if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
        pulseTimerRef.current = window.setTimeout(() => {
          setPressed(false);
        }, 180);
      }}
      onPointerUp={() => setPressed(false)}
      onPointerCancel={() => setPressed(false)}
      onPointerLeave={() => setPressed(false)}
    >
      <IconComponent
        size={size}
        strokeWidth={computedStrokeWidth}
        style={{
          transform: pressed ? "scale(0.92)" : "scale(1)",
          transition:
            "transform 150ms cubic-bezier(0.22, 1, 0.36, 1), stroke-width 150ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      />
    </span>
  );
}
