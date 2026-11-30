import { useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "../components/ui/Icon";
import { formatHeight, formatWeight, KG_TO_LBS } from "../features/dashboard/utils/dashboardUtils";
import { useBottomSheetDrag } from "../hooks/useBottomSheetDrag";
import type { Profile, ThemeMode } from "../types";

function formatGoalDelta(
  weightKg: number | string | null | undefined,
  goalKg: number | string | null | undefined,
  unit: string = "kg",
): string | null {
  const current = Number(weightKg);
  const goal = Number(goalKg);
  if (!Number.isFinite(current) || !Number.isFinite(goal) || current <= 0 || goal <= 0) {
    return null;
  }
  const diffKg = goal - current;
  const converted = unit === "lbs" ? diffKg * KG_TO_LBS : diffKg;
  const rounded = Math.round(converted * 10) / 10;
  if (Math.abs(rounded) < 0.1) return "At goal";
  const unitLabel = unit === "lbs" ? "lbs" : "kg";
  return `${rounded > 0 ? `+${rounded}` : rounded} ${unitLabel} to goal`;
}

export function ProfileDialog({
  open,
  profile,
  theme,
  storageError,
  onChangeTheme,
  onExportData,
  onImportData,
  onClose,
  onEdit,
  onLogout,
}: {
  open: boolean;
  profile: Profile | null;
  theme: ThemeMode;
  storageError: string;
  onChangeTheme: (theme: ThemeMode) => void;
  onExportData?: () => void;
  onImportData?: (rawText: string) => { error?: string } | undefined;
  onClose: () => void;
  onEdit: () => void;
  onLogout: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const [confirmingLogout, setConfirmingLogout] = useState(false);
  const [dataFeedback, setDataFeedback] = useState<{ type: "ok" | "error"; text: string } | null>(
    null,
  );
  const closeDialogRef = useRef<(() => void) | null>(null);
  const sheet = useBottomSheetDrag(dialogRef, () => closeDialogRef.current?.());

  const closeDialog = () => {
    setConfirmingLogout(false);
    setDataFeedback(null);
    sheet.resetSheet();
    onClose();
  };
  useEffect(() => {
    closeDialogRef.current = closeDialog;
  });

  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, [open, confirmingLogout]);

  useEffect(() => {
    if (!open) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  if (!open) return null;

  if (confirmingLogout) {
    return (
      <dialog
        className="mobile-profile-dialog mobile-logout-dialog"
        ref={dialogRef}
        aria-labelledby="logout-title"
        onCancel={(event) => {
          event.preventDefault();
          closeDialog();
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) closeDialog();
        }}
      >
        <div className="mobile-profile-card mobile-logout-confirm">
          <span className="mobile-dialog-mark mobile-dialog-mark-danger" aria-hidden="true">
            !
          </span>
          <h2 id="logout-title">Log out?</h2>
          <p>
            Make sure you&apos;ve exported your data. Logging out will permanently delete your
            profile, workouts, and progress stored on this device. This cannot be undone.
          </p>
          <button
            type="button"
            className="secondary full"
            onClick={() => setConfirmingLogout(false)}
          >
            Keep my data
          </button>
          <button
            type="button"
            className="mobile-danger-button full"
            onClick={() => {
              setConfirmingLogout(false);
              onLogout();
            }}
          >
            Delete data &amp; log out
          </button>
        </div>
      </dialog>
    );
  }

  const initials = profile?.name
    ?.trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  const profileSubtitle =
    [
      profile?.age ? `${profile.age} yrs` : null,
      profile?.frequency ? `${profile.frequency} days/week` : null,
    ]
      .filter(Boolean)
      .join(" · ") || "Personal profile";

  const goalDelta = formatGoalDelta(profile?.weight, profile?.goalW, profile?.weightUnit);
  const bodyStats: Array<{ label: string; value: string; note?: string | null }> = [
    { label: "Height", value: formatHeight(profile?.height, profile?.heightUnit) },
    { label: "Weight", value: formatWeight(profile?.weight, profile?.weightUnit) },
    { label: "Goal", value: formatWeight(profile?.goalW, profile?.weightUnit), note: goalDelta },
  ];

  const themeOptions: Array<[ThemeMode, string, IconName]> = [
    ["system", "System", "phone"],
    ["light", "Light", "sun"],
    ["dark", "Dark", "moon"],
  ];

  return (
    <dialog
      className={`mobile-profile-dialog ${sheet.expanded ? "expanded" : ""}`}
      ref={dialogRef}
      style={sheet.dragStyle || undefined}
      aria-labelledby="profile-title"
      onCancel={(event) => {
        event.preventDefault();
        closeDialog();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) closeDialog();
      }}
    >
      <div
        className="mobile-profile-sheet-top"
        onPointerDown={sheet.handleDragStart}
        onPointerMove={sheet.handleDragMove}
        onPointerUp={sheet.handleDragEnd}
        onPointerCancel={sheet.handleDragCancel}
      >
        <button
          type="button"
          className="mobile-sheet-handle-button"
          aria-label={
            sheet.expanded ? "Collapse profile sheet" : "Expand profile sheet to full screen"
          }
          onClick={sheet.toggleExpand}
        >
          <span className="mobile-sheet-handle" aria-hidden="true" />
        </button>
        <div className="mobile-profile-heading">
          <span className="mobile-dialog-mark mobile-dialog-monogram" aria-hidden="true">
            {initials || <Icon name="user" size={20} />}
          </span>
          <div className="mobile-profile-title-group">
            <h2 id="profile-title">{profile?.name || "Profile"}</h2>
            <span>{profileSubtitle}</span>
          </div>
          <button
            type="button"
            className="mobile-dialog-close"
            aria-label="Close profile"
            onClick={closeDialog}
          >
            <Icon name="close" size={20} />
          </button>
        </div>
      </div>
      <div className="mobile-profile-sheet-body">
        <div className="mobile-profile-stats" aria-label="Body stats">
          {bodyStats.map(({ label, value, note }) => (
            <button
              type="button"
              className="mobile-profile-stat"
              key={label}
              aria-label={`Edit ${label}: ${value}${note ? `, ${note}` : ""}`}
              onClick={onEdit}
            >
              <span>{label}</span>
              <b>{value}</b>
              {note && <small>{note}</small>}
            </button>
          ))}
        </div>
        <div className="mobile-profile-appearance">
          <span>Appearance</span>
          <div className="theme-segmented" role="group" aria-label="Appearance">
            {themeOptions.map(([value, label, icon]) => (
              <button
                type="button"
                key={value}
                aria-pressed={theme === value}
                className={theme === value ? "on" : ""}
                onClick={() => onChangeTheme(value)}
              >
                <Icon name={icon} size={14} />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="mobile-profile-actions">
          <button type="button" className="primary full" onClick={onEdit}>
            Edit profile
          </button>
          <div className="mobile-profile-data-group">
            <span>Data</span>
            <div className="mobile-profile-data-row">
              <button
                type="button"
                className="secondary full"
                onClick={() => {
                  onExportData?.();
                  setDataFeedback({ type: "ok", text: "Backup downloaded." });
                }}
              >
                Export data
              </button>
              <button
                type="button"
                className="secondary full"
                onClick={() => importInputRef.current?.click()}
              >
                Import data
              </button>
              <input
                ref={importInputRef}
                type="file"
                accept="application/json,.json"
                className="sr-only"
                aria-label="Import HTF backup file"
                onChange={async (event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (!file) return;
                  try {
                    const text = await file.text();
                    const result = onImportData?.(text);
                    if (result?.error) setDataFeedback({ type: "error", text: result.error });
                    else setDataFeedback({ type: "ok", text: "Backup restored." });
                  } catch {
                    setDataFeedback({ type: "error", text: "Could not read selected file." });
                  }
                }}
              />
            </div>
          </div>
          {dataFeedback && (
            <p
              className="mobile-profile-data-note"
              role={dataFeedback.type === "error" ? "alert" : "status"}
            >
              {dataFeedback.text}
            </p>
          )}
          <div className="mobile-profile-footer">
            <p className="mobile-profile-data-note">
              {storageError || "Saved locally on this device"}
            </p>
            <a
              className="mobile-legal-link"
              href="/legal.html"
              target="_blank"
              rel="noopener noreferrer"
            >
              Privacy &amp; terms
            </a>
            <button
              type="button"
              className="mobile-logout-text"
              onClick={() => setConfirmingLogout(true)}
            >
              Log out
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
