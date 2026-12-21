import {
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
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
  | "up"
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
  up: ChevronUp,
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
  if (!IconComponent) return null;

  const computedStrokeWidth = strokeWidth ?? (weight === "Bold" ? 2.15 : 1.75);

  return (
    <span
      className={className ? `app-icon ${className}` : "app-icon"}
      style={{ width: size, height: size }}
      data-weight={weight}
      aria-hidden="true"
    >
      <IconComponent size={size} strokeWidth={computedStrokeWidth} />
    </span>
  );
}

export function IconSwap({
  active,
  on,
  off,
  size = 20,
  weight = "Linear",
  className,
}: {
  active: boolean;
  on: IconName;
  off: IconName;
  size?: number;
  weight?: IconWeight;
  className?: string;
}) {
  return (
    <span className={className ? `icon-swap ${className}` : "icon-swap"} aria-hidden="true">
      <span className={`icon-swap__item ${active ? "is-active" : ""}`}>
        <Icon name={on} size={size} weight={weight} />
      </span>
      <span className={`icon-swap__item ${active ? "" : "is-active"}`}>
        <Icon name={off} size={size} weight={weight} />
      </span>
    </span>
  );
}
