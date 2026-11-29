import { Icon } from "../ui/Icon";

export function ProfileTrigger({ profile, onOpen }) {
  const initials = profile?.name?.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  return <button type="button" className="profile-trigger" aria-label={`Open ${profile?.name ? `${profile.name}'s profile` : "profile"}`} onClick={onOpen}>
    <span aria-hidden="true">{initials || <Icon name="user" size={20} />}</span>
  </button>;
}

export function TopBar({ profile, onOpenProfile, subtitle, rightSlot = null }) {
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

export function Nav({ tab, setTab, hasActiveWorkout = false, activeTone = "chest" }) {
  const items = [["today", "dumbbell", "Train"], ["plan", "calendar", "Plan"], ["progress", "trend", "Progress"]];

  return <nav className="bottom-nav" aria-label="Primary navigation">
    {items.map(([value, icon, label]) => {
      const active = tab === value;
      return <button key={value} type="button" className={active ? "on" : ""} aria-label={label} aria-current={active ? "page" : undefined} onClick={() => setTab(value)}>
        <span className="nav-icon-wrap">
          <Icon name={icon} />
          {value === "today" && hasActiveWorkout && <i className="nav-active-dot" data-tone={activeTone} aria-hidden="true" />}
        </span>
        <span>{label}</span>
      </button>;
    })}
  </nav>;
}
