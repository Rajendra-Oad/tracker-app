import { useCallback, useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import type { AppTab, Profile } from "../../types";
import { Avatar, AvatarFallback } from "../ui/avatar";
import { Button } from "../ui/button";
import { Icon, type IconName } from "../ui/Icon";

export function ProfileTrigger({
  profile,
  onOpen,
}: {
  profile: Profile | null;
  onOpen: (source: HTMLElement) => void;
}) {
  const initials = profile?.name
    ?.trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  return (
    <Button
      type="button"
      data-origin-id="profile-trigger"
      size="icon"
      variant="outline"
      className="h-11 w-11 rounded-xl font-bold"
      aria-label={`Open ${profile?.name ? `${profile.name}'s profile` : "profile"}`}
      onClick={(event) => onOpen(event.currentTarget)}
    >
      <Avatar className="size-full rounded-xl after:hidden" aria-hidden="true">
        <AvatarFallback className="rounded-xl bg-transparent font-bold text-foreground">
          {initials || <Icon name="user" size={18} />}
        </AvatarFallback>
      </Avatar>
    </Button>
  );
}

export function TopBar({
  profile,
  onOpenProfile,
  subtitle,
  rightSlot = null,
}: {
  profile: Profile | null;
  onOpenProfile: (source: HTMLElement) => void;
  subtitle: ReactNode;
  rightSlot?: ReactNode;
}) {
  return (
    <div className="app-header">
      <header className="app-topbar">
        <img
          className="app-wordmark app-preziv-wordmark"
          src="/brand/preziv-logo-white.svg"
          alt="PREZIV"
          width={118}
          height={30}
        />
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
  setTab: (tab: AppTab, source?: HTMLElement) => void;
  hasActiveWorkout?: boolean;
  activeTone?: string;
}) {
  const items: Array<[AppTab, IconName, string]> = [
    ["today", "dumbbell", "Train"],
    ["plan", "calendar", "Plan"],
    ["progress", "trend", "Progress"],
  ];

  const navRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const root = document.documentElement;
    const measure = () => root.style.setProperty("--nav-height", nav.offsetHeight + "px");
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(nav);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--nav-height");
    };
  }, []);

  const pillRef = useRef<HTMLSpanElement | null>(null);
  const tabRefs = useRef<Record<AppTab, HTMLButtonElement | null>>({
    today: null,
    plan: null,
    progress: null,
  });
  const hasMountedRef = useRef(false);

  const moveTo = useCallback((targetTab: AppTab, animate: boolean) => {
    const pill = pillRef.current;
    const button = tabRefs.current[targetTab];
    if (!pill || !button) return;

    if (!animate) {
      const prev = pill.style.transition;
      pill.style.transition = "none";
      pill.style.transform = `translateX(${button.offsetLeft}px)`;
      pill.style.width = `${button.offsetWidth}px`;
      void pill.offsetWidth;
      pill.style.transition = prev;
    } else {
      pill.style.transform = `translateX(${button.offsetLeft}px)`;
      pill.style.width = `${button.offsetWidth}px`;
    }
  }, []);

  useLayoutEffect(() => {
    const animate = hasMountedRef.current;
    hasMountedRef.current = true;
    moveTo(tab, animate);
  }, [tab, moveTo]);

  useEffect(() => {
    const handleResize = () => moveTo(tab, false);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [tab, moveTo]);

  return (
    <nav ref={navRef} className="bottom-nav t-tabs" aria-label="Primary navigation">
      <span ref={pillRef} className="t-tabs-pill" aria-hidden="true" />
      {items.map(([value, icon, label]) => {
        const active = tab === value;
        return (
          <button
            key={value}
            ref={(el) => {
              tabRefs.current[value] = el;
            }}
            type="button"
            className={`t-tab${active ? " on" : ""}`}
            aria-label={label}
            aria-current={active ? "page" : undefined}
            onClick={(event) => setTab(value, event.currentTarget)}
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
