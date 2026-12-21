import { Fragment, useEffect, useRef, useState } from "react";
import {
  deleteCorruptBackup,
  listCorruptBackups,
  parseImportedState,
  type LocalBackupEntry,
} from "../app/appState";
import {
  MAX_BACKUP_FILE_BYTES,
  summarizeBackupDiff,
  type BackupDiffSummary,
} from "../app/backupMerge";
import { deleteRecoveryBackupFromDb, listRecoveryBackupsFromDb } from "../db/htfDb";
import { DataPrivacyCenter } from "./DataPrivacyCenter";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../components/ui/alert-dialog";
import { Avatar, AvatarFallback } from "../components/ui/avatar";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "../components/ui/drawer";
import { Icon, IconSwap, type IconName } from "../components/ui/Icon";
import { Input } from "../components/ui/input";
import { Separator } from "../components/ui/separator";
import { ToggleGroup, ToggleGroupItem } from "../components/ui/toggle-group";
import { formatHeight, formatWeight, KG_TO_LBS } from "../features/dashboard/utils/dashboardUtils";
import { decryptBackupPayload, isEncryptedBackupEnvelope } from "../lib/backupCrypto";
import type { CookieConsentChoice } from "../lib/cookieConsent";
import type { AppState, BodyWeightEntry, LogEntry, Objective, Profile, ThemeMode } from "../types";

const OBJECTIVE_LABELS: Record<Objective, string> = {
  muscle: "Build muscle",
  "fat-loss": "Burn fat",
  strength: "Get stronger",
  fitness: "Improve fitness",
};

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
  currentState,
  theme,
  cookieConsent,
  storageError,
  onChangeTheme,
  onChangeCookieConsent,
  onExportData,
  onImportData,
  onDeleteLogEntry,
  onDeleteBodyWeight,
  onApplySyncedState,
  onClose,
  onEdit,
  onLogout,
}: {
  open: boolean;
  profile: Profile | null;
  currentState?: AppState;
  theme: ThemeMode;
  cookieConsent?: CookieConsentChoice | null;
  storageError: string;
  onChangeTheme: (theme: ThemeMode) => void;
  onChangeCookieConsent?: (choice: CookieConsentChoice) => void;
  onExportData?: () => void;
  onImportData?: (rawText: string, mode?: "merge" | "replace") => { error?: string } | undefined;
  onDeleteLogEntry?: (targetEntry: Pick<LogEntry, "id" | "d">) => void;
  onDeleteBodyWeight?: (id: BodyWeightEntry["id"]) => void;
  onApplySyncedState?: (nextState: AppState) => void;
  onClose: () => void;
  onEdit: () => void;
  onLogout: () => void;
}) {
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const [confirmingLogout, setConfirmingLogout] = useState(false);
  const [privacyCenterOpen, setPrivacyCenterOpen] = useState(false);
  const [pendingImport, setPendingImport] = useState<{
    rawText: string;
    name: string;
    workoutCount: number;
    diff: BackupDiffSummary | null;
  } | null>(null);
  const [pendingEncryptedRaw, setPendingEncryptedRaw] = useState<string | null>(null);
  const [decryptPassphrase, setDecryptPassphrase] = useState("");
  const [decryptError, setDecryptError] = useState("");
  const [recoveryBackups, setRecoveryBackups] = useState<LocalBackupEntry[]>([]);
  const [dataFeedback, setDataFeedback] = useState<{ type: "ok" | "error"; text: string } | null>(
    null,
  );

  const refreshRecoveryBackups = () => {
    const localEntries = listCorruptBackups();
    void listRecoveryBackupsFromDb().then((dbEntries) => {
      const merged = new Map<string, LocalBackupEntry>();
      for (const item of [...dbEntries, ...localEntries]) {
        if (!merged.has(item.key)) merged.set(item.key, item);
      }
      setRecoveryBackups([...merged.values()].sort((a, b) => b.timestamp - a.timestamp));
    });
  };

  useEffect(() => {
    if (open) {
      refreshRecoveryBackups();
    }
  }, [open]);

  const closeDialog = () => {
    setConfirmingLogout(false);
    setPendingImport(null);
    setDataFeedback(null);
    onClose();
  };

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
      profile?.objective ? OBJECTIVE_LABELS[profile.objective] : null,
      profile?.frequency ? `${profile.frequency} days/wk` : null,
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
    <>
      <Drawer
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) closeDialog();
        }}
        showSwipeHandle
      >
        <DrawerContent className="max-h-[88dvh] rounded-t-3xl">
          <DrawerHeader className="flex-row items-center gap-3 px-5 pt-2 pb-3 text-left">
            <Avatar className="h-11 w-11 shrink-0 rounded-xl after:rounded-xl" aria-hidden="true">
              <AvatarFallback className="rounded-xl bg-primary text-sm font-bold text-primary-foreground">
                {initials || <Icon name="user" size={20} />}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <DrawerTitle className="truncate text-base font-semibold text-foreground">
                {profile?.name || "Profile"}
              </DrawerTitle>
              <p className="truncate text-xs text-muted-foreground">{profileSubtitle}</p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              aria-label="Edit profile"
              className="h-11 px-3 rounded-xl text-xs font-medium"
              onClick={onEdit}
            >
              Edit
            </Button>
          </DrawerHeader>

          <div className="flex flex-col gap-4 overflow-y-auto px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]">
            <Card className="rounded-2xl border bg-card py-0 gap-0">
              <div
                className="grid grid-cols-[1fr_auto_1fr_auto_1fr] items-stretch"
                aria-label="Body stats"
              >
                {bodyStats.map(({ label, value, note }, index) => (
                  <Fragment key={label}>
                    {index > 0 && <Separator orientation="vertical" />}
                    <Button
                      type="button"
                      variant="ghost"
                      className="h-auto flex-col items-start justify-start gap-0.5 rounded-none px-3.5 py-3 text-left"
                      aria-label={`Edit ${label}: ${value}${note ? `, ${note}` : ""}`}
                      onClick={onEdit}
                    >
                      <span className="text-[11px] font-medium text-muted-foreground">{label}</span>
                      <span className="text-sm font-semibold text-foreground tabular-nums">
                        {value}
                      </span>
                      {note && (
                        <span className="text-[11px] font-normal text-muted-foreground">
                          {note}
                        </span>
                      )}
                    </Button>
                  </Fragment>
                ))}
              </div>
            </Card>

            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-muted-foreground">Appearance</span>
              <ToggleGroup
                type="single"
                value={theme}
                onValueChange={(value) => {
                  if (value) onChangeTheme(value as ThemeMode);
                }}
                aria-label="Appearance"
                className="w-full"
              >
                {themeOptions.map(([value, label, icon]) => (
                  <ToggleGroupItem
                    key={value}
                    value={value}
                    className="h-11 flex-1 gap-1.5 rounded-lg text-xs font-medium"
                  >
                    <IconSwap active={theme === value} on="check" off={icon} size={14} />
                    <span>{label}</span>
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>

            {onChangeCookieConsent && (
              <div className="flex flex-col gap-2">
                <span className="text-xs font-medium text-muted-foreground">
                  Storage &amp; cookies
                </span>
                <ToggleGroup
                  type="single"
                  value={cookieConsent ?? "essential"}
                  onValueChange={(value) => {
                    if (value === "essential" || value === "accepted") {
                      onChangeCookieConsent(value);
                    }
                  }}
                  aria-label="Storage and cookies preference"
                  className="w-full"
                >
                  <ToggleGroupItem
                    value="essential"
                    className="h-11 flex-1 rounded-lg text-xs font-medium"
                  >
                    Essential only
                  </ToggleGroupItem>
                  <ToggleGroupItem
                    value="accepted"
                    className="h-11 flex-1 rounded-lg text-xs font-medium"
                  >
                    Accept all
                  </ToggleGroupItem>
                </ToggleGroup>
              </div>
            )}

            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-muted-foreground">Data &amp; settings</span>
              <Card className="overflow-hidden rounded-2xl border bg-card py-0 gap-0">
                {currentState && (
                  <>
                    <Button
                      type="button"
                      variant="ghost"
                      className="h-12 w-full justify-between rounded-none px-4 font-medium"
                      onClick={() => setPrivacyCenterOpen(true)}
                    >
                      <span>Data &amp; privacy center</span>
                      <span className="text-muted-foreground">
                        <Icon name="right" size={16} />
                      </span>
                    </Button>
                    <Separator />
                  </>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  className="h-12 w-full justify-between rounded-none px-4 font-medium"
                  onClick={() => {
                    onExportData?.();
                    setDataFeedback({ type: "ok", text: "Backup downloaded." });
                  }}
                >
                  <span>Export backup</span>
                  <span className="text-muted-foreground">
                    <Icon name="right" size={16} />
                  </span>
                </Button>
                <Separator />
                <Button
                  type="button"
                  variant="ghost"
                  className="h-12 w-full justify-between rounded-none px-4 font-medium"
                  onClick={() => importInputRef.current?.click()}
                >
                  <span>Import backup</span>
                  <span className="text-muted-foreground">
                    <Icon name="right" size={16} />
                  </span>
                </Button>
                <Separator />
                <Button
                  type="button"
                  variant="ghost"
                  className="h-12 w-full justify-between rounded-none px-4 font-medium text-destructive hover:text-destructive"
                  onClick={() => setConfirmingLogout(true)}
                >
                  <span>Reset local data</span>
                  <Icon name="right" size={16} />
                </Button>
              </Card>

              <input
                ref={importInputRef}
                type="file"
                accept="application/json,.json,.htfenc"
                className="sr-only"
                aria-label="Import HTF backup file"
                onChange={async (event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (!file) return;
                  if (file.size > MAX_BACKUP_FILE_BYTES) {
                    setDataFeedback({
                      type: "error",
                      text: "Backup file is too large (max 10 MB).",
                    });
                    return;
                  }
                  try {
                    const text = await file.text();
                    if (isEncryptedBackupEnvelope(text)) {
                      setDecryptPassphrase("");
                      setDecryptError("");
                      setPendingEncryptedRaw(text);
                      return;
                    }
                    const preview = parseImportedState(text);
                    if (preview.error || !preview.state?.profile) {
                      setDataFeedback({
                        type: "error",
                        text: preview.error || "Could not read backup JSON file.",
                      });
                      return;
                    }
                    setPendingImport({
                      rawText: text,
                      name: preview.state.profile.name,
                      workoutCount: preview.state.log.length,
                      diff: currentState ? summarizeBackupDiff(currentState, preview.state) : null,
                    });
                  } catch {
                    setDataFeedback({ type: "error", text: "Could not read selected file." });
                  }
                }}
              />

              {recoveryBackups.length > 0 && (
                <div className="mt-2 flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-muted-foreground">
                    Recovery backups ({recoveryBackups.length})
                  </span>
                  <Card className="overflow-hidden rounded-2xl border bg-card py-0 gap-0">
                    {recoveryBackups.map((backup, index) => {
                      const label = backup.timestamp
                        ? new Date(backup.timestamp).toLocaleString(undefined, {
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : backup.key;
                      const parsed = parseImportedState(backup.raw);
                      const restorable = Boolean(parsed.state?.profile && !parsed.error);
                      return (
                        <Fragment key={backup.key}>
                          {index > 0 && <Separator />}
                          <div className="flex items-center justify-between gap-2 px-3.5 py-2">
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-medium text-foreground">
                                {restorable ? `Backup · ${label}` : `Corrupt data · ${label}`}
                              </p>
                              <p className="truncate text-[11px] text-muted-foreground">
                                {restorable
                                  ? `${parsed.state?.profile?.name} (${parsed.state?.log.length || 0} workouts)`
                                  : "Unreadable JSON snapshot"}
                              </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              {restorable && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  className="h-11 rounded-xl px-3 text-xs font-medium"
                                  onClick={() => {
                                    const res = onImportData?.(backup.raw, "replace");
                                    if (res?.error) {
                                      setDataFeedback({ type: "error", text: res.error });
                                    } else {
                                      deleteCorruptBackup(backup.key);
                                      void deleteRecoveryBackupFromDb(backup.key);
                                      refreshRecoveryBackups();
                                      setDataFeedback({
                                        type: "ok",
                                        text: "Recovery backup restored.",
                                      });
                                    }
                                  }}
                                >
                                  Restore
                                </Button>
                              )}
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-11 rounded-xl px-3 text-xs font-medium text-destructive hover:text-destructive"
                                aria-label={`Delete recovery backup from ${label}`}
                                onClick={() => {
                                  deleteCorruptBackup(backup.key);
                                  void deleteRecoveryBackupFromDb(backup.key);
                                  refreshRecoveryBackups();
                                }}
                              >
                                Delete
                              </Button>
                            </div>
                          </div>
                        </Fragment>
                      );
                    })}
                  </Card>
                </div>
              )}

              {dataFeedback && (
                <p
                  key={`${dataFeedback.type}-${dataFeedback.text}`}
                  className="text-xs text-muted-foreground"
                  role={dataFeedback.type === "error" ? "alert" : "status"}
                >
                  {dataFeedback.text}
                </p>
              )}
            </div>

            <div className="flex items-center justify-between pt-1 text-xs text-muted-foreground">
              <span>{storageError || "Saved locally on this device"}</span>
              <a
                className="underline underline-offset-4 hover:text-foreground"
                href="/legal.html"
                target="_blank"
                rel="noopener noreferrer"
              >
                Privacy &amp; terms
              </a>
            </div>
          </div>
        </DrawerContent>
      </Drawer>

      <AlertDialog
        open={Boolean(pendingEncryptedRaw)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setPendingEncryptedRaw(null);
            setDecryptPassphrase("");
            setDecryptError("");
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Decrypt backup (.htfenc)</AlertDialogTitle>
            <AlertDialogDescription>
              Enter the passphrase used to encrypt this HTF backup file.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="grid gap-2">
            <Input
              type="password"
              className="h-11 rounded-xl"
              placeholder="Backup passphrase"
              value={decryptPassphrase}
              onChange={(e) => {
                setDecryptError("");
                setDecryptPassphrase(e.target.value);
              }}
            />
            {decryptError && (
              <p className="text-xs text-destructive" role="alert">
                {decryptError}
              </p>
            )}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 rounded-xl font-medium">Cancel</AlertDialogCancel>
            <Button
              type="button"
              className="h-11 rounded-xl font-medium"
              onClick={async () => {
                if (!pendingEncryptedRaw) return;
                try {
                  const decrypted = await decryptBackupPayload(
                    pendingEncryptedRaw,
                    decryptPassphrase,
                  );
                  const preview = parseImportedState(decrypted);
                  if (preview.error || !preview.state?.profile) {
                    setDecryptError(preview.error || "Decrypted backup is invalid.");
                    return;
                  }
                  setPendingEncryptedRaw(null);
                  setDecryptPassphrase("");
                  setPendingImport({
                    rawText: decrypted,
                    name: preview.state.profile.name,
                    workoutCount: preview.state.log.length,
                    diff: currentState ? summarizeBackupDiff(currentState, preview.state) : null,
                  });
                } catch (err) {
                  setDecryptError(err instanceof Error ? err.message : "Could not decrypt backup.");
                }
              }}
            >
              Decrypt
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={Boolean(pendingImport)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setPendingImport(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Import backup?</AlertDialogTitle>
            <AlertDialogDescription>
              Backup for <strong>{pendingImport?.name}</strong> ({pendingImport?.workoutCount ?? 0}{" "}
              workouts
              {pendingImport?.diff
                ? `, ${pendingImport.diff.newWorkouts} new workout${pendingImport.diff.newWorkouts === 1 ? "" : "s"}, ${pendingImport.diff.newWeights} new weight entr${pendingImport.diff.newWeights === 1 ? "y" : "ies"}`
                : ""}
              ). Choose <strong>Merge</strong> to keep your current history and add new entries, or{" "}
              <strong>Replace</strong> to overwrite everything (a recovery snapshot will be saved
              first).
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col gap-2 sm:flex-row">
            <AlertDialogCancel className="h-11 rounded-xl font-medium">Cancel</AlertDialogCancel>
            <Button
              type="button"
              variant="outline"
              className="h-11 rounded-xl font-medium"
              onClick={() => {
                if (!pendingImport) return;
                const result = onImportData?.(pendingImport.rawText, "replace");
                setPendingImport(null);
                refreshRecoveryBackups();
                if (result?.error) setDataFeedback({ type: "error", text: result.error });
                else setDataFeedback({ type: "ok", text: "Backup replaced current data." });
              }}
            >
              Replace all
            </Button>
            <AlertDialogAction
              className="h-11 rounded-xl font-medium"
              onClick={() => {
                if (!pendingImport) return;
                const result = onImportData?.(pendingImport.rawText, "merge");
                setPendingImport(null);
                refreshRecoveryBackups();
                if (result?.error) setDataFeedback({ type: "error", text: result.error });
                else setDataFeedback({ type: "ok", text: "Backup merged with current data." });
              }}
            >
              Merge with current
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmingLogout} onOpenChange={setConfirmingLogout}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reset local data?</AlertDialogTitle>
            <AlertDialogDescription>
              Make sure you&apos;ve exported your backup. Resetting will permanently delete your
              profile, workouts, and progress stored on this device. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 rounded-xl font-medium">
              Keep my data
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              className="h-11 rounded-xl font-medium"
              onClick={() => {
                setConfirmingLogout(false);
                onLogout();
              }}
            >
              Reset local data
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {currentState && (
        <DataPrivacyCenter
          open={privacyCenterOpen}
          state={currentState}
          cookieConsent={cookieConsent}
          onClose={() => setPrivacyCenterOpen(false)}
          onChangeCookieConsent={onChangeCookieConsent}
          onExportData={onExportData}
          onTriggerImport={() => {
            setPrivacyCenterOpen(false);
            importInputRef.current?.click();
          }}
          onDeleteLogEntry={onDeleteLogEntry}
          onDeleteBodyWeight={onDeleteBodyWeight}
          onApplySyncedState={onApplySyncedState}
          onResetAll={onLogout}
        />
      )}
    </>
  );
}
