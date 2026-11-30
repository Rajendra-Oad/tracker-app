import type { ReactNode } from "react";
import type { AppTab, Profile } from "../../types";
import { Icon, type IconName } from "../ui/Icon";

export function ProfileTrigger({
  profile,
  onOpen,
}: {
  profile: Profile | null;
  onOpen: () => void;
}) {
  const initials = profile?.name
    ?.trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  return (
    <button
      type="button"
      className="profile-trigger"
      aria-label={`Open ${profile?.name ? `${profile.name}'s profile` : "profile"}`}
      onClick={onOpen}
    >
      <span aria-hidden="true">{initials || <Icon name="user" size={20} />}</span>
    </button>
  );
}

export function TopBar({
  profile,
  onOpenProfile,
  subtitle,
  rightSlot = null,
}: {
  profile: Profile | null;
  onOpenProfile: () => void;
  subtitle: ReactNode;
  rightSlot?: ReactNode;
}) {
  return (
    <div className="app-header">
      <header className="app-topbar">
        <span className="app-wordmark">HTF</span>
        <ProfileTrigger profile={profile} onOpen={onOpenProfile} />
      </header>
      <div className="app-subtitle-row">
        <p className="app-subtitle">{subtitle}</p>
        {rightSlot}
      </div>
    </div>
  );
}

export function Nav({
  tab,
  setTab,
  hasActiveWorkout = false,
  activeTone = "chest",
}: {
  tab: AppTab;
  setTab: (tab: AppTab) => void;
  hasActiveWorkout?: boolean;
  activeTone?: string;
}) {
  const items: Array<[AppTab, IconName, string]> = [
    ["today", "dumbbell", "Train"],
    ["plan", "calendar", "Plan"],
    ["progress", "trend", "Progress"],
  ];

  return (
    <nav className="bottom-nav" aria-label="Primary navigation">
      {items.map(([value, icon, label]) => {
        const active = tab === value;
        return (
          <button
            key={value}
            type="button"
            className={active ? "on" : ""}
            aria-label={label}
            aria-current={active ? "page" : undefined}
            onClick={() => setTab(value)}
          >
            <span className="nav-icon-wrap">
              <Icon name={icon} size={20} weight={active ? "Bold" : "Linear"} />
              {value === "today" && hasActiveWorkout && (
                <i className="nav-active-dot" data-tone={activeTone} aria-hidden="true" />
              )}
            </span>
            <span>{label}</span>
          </button>
        );
      })}
    </nav>
  );
}
