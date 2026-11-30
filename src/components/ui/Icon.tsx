import type { ComponentType } from "react";
import type { IconProps } from "@solar-icons/react/lib/types";
import { AddIcon as AddBoldIcon } from "@solar-icons/react/bold/add";
import { AltArrowDownIcon as AltArrowDownBoldIcon } from "@solar-icons/react/bold/alt-arrow-down";
import { AltArrowLeftIcon as AltArrowLeftBoldIcon } from "@solar-icons/react/bold/alt-arrow-left";
import { AltArrowRightIcon as AltArrowRightBoldIcon } from "@solar-icons/react/bold/alt-arrow-right";
import { CalendarIcon as CalendarBoldIcon } from "@solar-icons/react/bold/calendar";
import { ChartIcon as ChartBoldIcon } from "@solar-icons/react/bold/chart";
import { CheckIcon as CheckBoldIcon } from "@solar-icons/react/bold/check";
import { CheckSquareIcon as CheckSquareBoldIcon } from "@solar-icons/react/bold/check-square";
import { ClockCircleIcon as ClockCircleBoldIcon } from "@solar-icons/react/bold/clock-circle";
import { CloseIcon as CloseBoldIcon } from "@solar-icons/react/bold/close";
import { DumbbellLargeIcon as DumbbellLargeBoldIcon } from "@solar-icons/react/bold/dumbbell-large";
import { InfoCircleIcon as InfoCircleBoldIcon } from "@solar-icons/react/bold/info-circle";
import { MagnifierIcon as MagnifierBoldIcon } from "@solar-icons/react/bold/magnifier";
import { MenuDotsIcon as MenuDotsBoldIcon } from "@solar-icons/react/bold/menu-dots";
import { MoonIcon as MoonBoldIcon } from "@solar-icons/react/bold/moon";
import { PauseIcon as PauseBoldIcon } from "@solar-icons/react/bold/pause";
import { PlayIcon as PlayBoldIcon } from "@solar-icons/react/bold/play";
import { SmartphoneIcon as SmartphoneBoldIcon } from "@solar-icons/react/bold/smartphone";
import { SunIcon as SunBoldIcon } from "@solar-icons/react/bold/sun";
import { TrashBinTrashIcon as TrashBinTrashBoldIcon } from "@solar-icons/react/bold/trash-bin-trash";
import { UserIcon as UserBoldIcon } from "@solar-icons/react/bold/user";
import { AddIcon as AddLinearIcon } from "@solar-icons/react/linear/add";
import { AltArrowDownIcon as AltArrowDownLinearIcon } from "@solar-icons/react/linear/alt-arrow-down";
import { AltArrowLeftIcon as AltArrowLeftLinearIcon } from "@solar-icons/react/linear/alt-arrow-left";
import { AltArrowRightIcon as AltArrowRightLinearIcon } from "@solar-icons/react/linear/alt-arrow-right";
import { CalendarIcon as CalendarLinearIcon } from "@solar-icons/react/linear/calendar";
import { ChartIcon as ChartLinearIcon } from "@solar-icons/react/linear/chart";
import { CheckIcon as CheckLinearIcon } from "@solar-icons/react/linear/check";
import { CheckSquareIcon as CheckSquareLinearIcon } from "@solar-icons/react/linear/check-square";
import { ClockCircleIcon as ClockCircleLinearIcon } from "@solar-icons/react/linear/clock-circle";
import { CloseIcon as CloseLinearIcon } from "@solar-icons/react/linear/close";
import { DumbbellLargeIcon as DumbbellLargeLinearIcon } from "@solar-icons/react/linear/dumbbell-large";
import { InfoCircleIcon as InfoCircleLinearIcon } from "@solar-icons/react/linear/info-circle";
import { MagnifierIcon as MagnifierLinearIcon } from "@solar-icons/react/linear/magnifier";
import { MenuDotsIcon as MenuDotsLinearIcon } from "@solar-icons/react/linear/menu-dots";
import { MoonIcon as MoonLinearIcon } from "@solar-icons/react/linear/moon";
import { PauseIcon as PauseLinearIcon } from "@solar-icons/react/linear/pause";
import { PlayIcon as PlayLinearIcon } from "@solar-icons/react/linear/play";
import { SmartphoneIcon as SmartphoneLinearIcon } from "@solar-icons/react/linear/smartphone";
import { SunIcon as SunLinearIcon } from "@solar-icons/react/linear/sun";
import { TrashBinTrashIcon as TrashBinTrashLinearIcon } from "@solar-icons/react/linear/trash-bin-trash";
import { UserIcon as UserLinearIcon } from "@solar-icons/react/linear/user";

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

type SolarPair = {
  Linear: ComponentType<IconProps>;
  Bold: ComponentType<IconProps>;
};

const SOLAR_ICONS: Record<IconName, SolarPair> = {
  dumbbell: { Linear: DumbbellLargeLinearIcon, Bold: DumbbellLargeBoldIcon },
  checks: { Linear: CheckSquareLinearIcon, Bold: CheckSquareBoldIcon },
  calendar: { Linear: CalendarLinearIcon, Bold: CalendarBoldIcon },
  info: { Linear: InfoCircleLinearIcon, Bold: InfoCircleBoldIcon },
  trend: { Linear: ChartLinearIcon, Bold: ChartBoldIcon },
  play: { Linear: PlayLinearIcon, Bold: PlayBoldIcon },
  pause: { Linear: PauseLinearIcon, Bold: PauseBoldIcon },
  left: { Linear: AltArrowLeftLinearIcon, Bold: AltArrowLeftBoldIcon },
  right: { Linear: AltArrowRightLinearIcon, Bold: AltArrowRightBoldIcon },
  user: { Linear: UserLinearIcon, Bold: UserBoldIcon },
  close: { Linear: CloseLinearIcon, Bold: CloseBoldIcon },
  check: { Linear: CheckLinearIcon, Bold: CheckBoldIcon },
  plus: { Linear: AddLinearIcon, Bold: AddBoldIcon },
  search: { Linear: MagnifierLinearIcon, Bold: MagnifierBoldIcon },
  trash: { Linear: TrashBinTrashLinearIcon, Bold: TrashBinTrashBoldIcon },
  down: { Linear: AltArrowDownLinearIcon, Bold: AltArrowDownBoldIcon },
  more: { Linear: MenuDotsLinearIcon, Bold: MenuDotsBoldIcon },
  slow: { Linear: ClockCircleLinearIcon, Bold: ClockCircleBoldIcon },
  phone: { Linear: SmartphoneLinearIcon, Bold: SmartphoneBoldIcon },
  sun: { Linear: SunLinearIcon, Bold: SunBoldIcon },
  moon: { Linear: MoonLinearIcon, Bold: MoonBoldIcon },
};

export function Icon({
  name,
  size = 20,
  weight = "Linear",
}: {
  name: IconName;
  size?: number;
  weight?: IconWeight;
}) {
  const pair = SOLAR_ICONS[name];
  const Glyph = pair ? pair[weight] : null;
  if (!Glyph) return null;

  return (
    <span className="app-icon" data-weight={weight} aria-hidden="true">
      <Glyph size={size} color="currentColor" aria-hidden="true" />
    </span>
  );
}
