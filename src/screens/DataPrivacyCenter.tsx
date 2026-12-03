import { Fragment, useEffect, useState } from "react";
import { formatLogEntryTitle, STORAGE_VERSION } from "../app/appState";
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
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "../components/ui/drawer";
import { Icon } from "../components/ui/Icon";
import { Input } from "../components/ui/input";
import { Separator } from "../components/ui/separator";
import { ToggleGroup, ToggleGroupItem } from "../components/ui/toggle-group";
import { isIndexedDbAvailable, listRecoveryBackupsFromDb } from "../db/htfDb";
import { dateKey, formatWeight } from "../features/dashboard/utils/dashboardUtils";
import { encryptBackupPayload } from "../lib/backupCrypto";
import type { CookieConsentChoice } from "../lib/cookieConsent";
import {
  getOrCreateDeviceId,
  getSessionSyncPassphrase,
  getSyncConfig,
  hasPendingSync,
  pullAndMergeEncryptedSync,
  pushEncryptedSync,
  saveSyncConfig,
  setSessionSyncPassphrase,
} from "../lib/syncEngine";
import {
  clearMediaCaches,
  getHapticsEnabled,
  getLowPower2DMode,
  setHapticsEnabled,
  setLowPower2DMode,
} from "../lib/visualPreferences";
import type { AppState, BodyWeightEntry, LogEntry } from "../types";

interface StorageSummary {
  usedBytes: number | null;
  quotaBytes: number | null;
  persisted: boolean | null;
  recoveryCount: number;
}

function formatBytes(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes)) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function DataPrivacyCenter({
  open,
  state,
  cookieConsent,
  onClose,
  onChangeCookieConsent,
  onExportData,
  onTriggerImport,
  onDeleteLogEntry,
  onDeleteBodyWeight,
  onApplySyncedState,
  onResetAll,
}: {
  open: boolean;
  state: AppState;
  cookieConsent?: CookieConsentChoice | null;
  onClose: () => void;
  onChangeCookieConsent?: (choice: CookieConsentChoice) => void;
  onExportData?: () => void;
  onTriggerImport?: () => void;
  onDeleteLogEntry?: (entry: Pick<LogEntry, "id" | "d">) => void;
  onDeleteBodyWeight?: (id: string) => void;
  onApplySyncedState?: (nextState: AppState) => void;
  onResetAll?: () => void;
}) {
  const [lowPower2D, setLowPower2D] = useState(() => getLowPower2DMode());
  const [hapticsOn, setHapticsOn] = useState(() => getHapticsEnabled());
  const [recordTab, setRecordTab] = useState<"workouts" | "weights">("workouts");
  const [confirmReset, setConfirmReset] = useState(false);
  const [encryptDialogOpen, setEncryptDialogOpen] = useState(false);
  const [passphrase, setPassphrase] = useState("");
  const [encryptError, setEncryptError] = useState("");
  const [syncConfig, setSyncConfig] = useState(() => getSyncConfig());
  const [syncPassphrase, setSyncPassphrase] = useState(() => getSessionSyncPassphrase());
  const [syncBusy, setSyncBusy] = useState(false);
  const [feedback, setFeedback] = useState<string>("");
  const [storageInfo, setStorageInfo] = useState<StorageSummary>({
    usedBytes: null,
    quotaBytes: null,
    persisted: null,
    recoveryCount: 0,
  });

  useEffect(() => {
    if (!open) return;
    let active = true;
    const loadInfo = async () => {
      let usedBytes: number | null = null;
      let quotaBytes: number | null = null;
      let persisted: boolean | null = null;
      try {
        if (navigator.storage?.estimate) {
          const est = await navigator.storage.estimate();
          usedBytes = typeof est.usage === "number" ? est.usage : null;
          quotaBytes = typeof est.quota === "number" ? est.quota : null;
        }
        if (navigator.storage?.persisted) {
          persisted = await navigator.storage.persisted();
        }
      } catch {
        // Ignore storage API errors
      }
      const backups = await listRecoveryBackupsFromDb().catch(() => []);
      if (active) {
        setStorageInfo({
          usedBytes,
          quotaBytes,
          persisted,
          recoveryCount: backups.length,
        });
      }
    };
    void loadInfo();
    return () => {
      active = false;
    };
  }, [open, state.log.length, state.bodyWeightLog.length]);

  const sortedWorkouts = [...(state.log || [])].sort((a, b) => b.d - a.d).slice(0, 20);
  const sortedWeights = [...(state.bodyWeightLog || [])].sort((a, b) => b.d - a.d).slice(0, 20);
  const weightUnit = state.profile?.weightUnit || "kg";

  return (
    <>
      <Drawer
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setFeedback("");
            onClose();
          }
        }}
        showSwipeHandle
      >
        <DrawerContent className="max-h-[90dvh] rounded-t-3xl">
          <DrawerHeader className="flex-row items-center justify-between gap-3 px-5 pt-2 pb-3 text-left">
            <div className="min-w-0 flex-1">
              <DrawerTitle className="text-base font-semibold text-foreground">
                Data &amp; Privacy Center
              </DrawerTitle>
              <p className="text-xs text-muted-foreground">
                Local-first storage · Zero tracking · Full ownership
              </p>
            </div>
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="h-11 w-11 rounded-xl"
              aria-label="Close Data and Privacy Center"
              onClick={onClose}
            >
              <Icon name="close" size={16} />
            </Button>
          </DrawerHeader>

          <div className="flex flex-col gap-4 overflow-y-auto px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]">
            <Card className="rounded-2xl border bg-card p-4 gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-foreground">Where your data lives</span>
                <span className="rounded-full border border-border px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                  {storageInfo.persisted ? "Persistent storage" : "Standard browser storage"}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Workouts, body weight, and backups are stored locally in{" "}
                <strong className="font-medium text-foreground">
                  {isIndexedDbAvailable() ? "IndexedDB (htf-db)" : "localStorage"}
                </strong>
                . Only theme and boot preferences use{" "}
                <code className="text-[11px]">localStorage</code>. Nothing is sent to any server.
              </p>
              <Separator />
              <div className="grid grid-cols-3 gap-2 pt-0.5 text-center">
                <div>
                  <span className="block text-[11px] text-muted-foreground">Workouts</span>
                  <strong className="text-sm font-semibold tabular-nums text-foreground">
                    {state.log.length}
                  </strong>
                </div>
                <div>
                  <span className="block text-[11px] text-muted-foreground">Weight logs</span>
                  <strong className="text-sm font-semibold tabular-nums text-foreground">
                    {state.bodyWeightLog.length}
                  </strong>
                </div>
                <div>
                  <span className="block text-[11px] text-muted-foreground">Storage used</span>
                  <strong className="text-sm font-semibold tabular-nums text-foreground">
                    {formatBytes(storageInfo.usedBytes)}
                  </strong>
                </div>
              </div>
            </Card>

            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                3D &amp; battery preference
              </span>
              <ToggleGroup
                type="single"
                value={lowPower2D ? "2d" : "3d"}
                onValueChange={(value) => {
                  if (!value) return;
                  const next = value === "2d";
                  setLowPower2D(next);
                  setLowPower2DMode(next);
                  setFeedback(
                    next
                      ? "Low-power 2D mode enabled for future exercises."
                      : "3D exercise demos enabled by default.",
                  );
                }}
                aria-label="Exercise visual mode preference"
                className="w-full"
              >
                <ToggleGroupItem value="3d" className="h-11 flex-1 rounded-lg text-xs font-medium">
                  3D + 2D (Default)
                </ToggleGroupItem>
                <ToggleGroupItem value="2d" className="h-11 flex-1 rounded-lg text-xs font-medium">
                  Low-power 2D
                </ToggleGroupItem>
              </ToggleGroup>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-muted-foreground">Haptic feedback</span>
              <ToggleGroup
                type="single"
                value={hapticsOn ? "on" : "off"}
                onValueChange={(value) => {
                  if (!value) return;
                  const next = value === "on";
                  setHapticsOn(next);
                  setHapticsEnabled(next);
                  setFeedback(next ? "Haptic vibration enabled." : "Haptic vibration disabled.");
                }}
                aria-label="Haptic feedback preference"
                className="w-full"
              >
                <ToggleGroupItem value="on" className="h-11 flex-1 rounded-lg text-xs font-medium">
                  On
                </ToggleGroupItem>
                <ToggleGroupItem value="off" className="h-11 flex-1 rounded-lg text-xs font-medium">
                  Off
                </ToggleGroupItem>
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
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">
                  Manage stored records
                </span>
                <ToggleGroup
                  type="single"
                  value={recordTab}
                  onValueChange={(val) => {
                    if (val === "workouts" || val === "weights") setRecordTab(val);
                  }}
                  aria-label="Record type"
                >
                  <ToggleGroupItem
                    value="workouts"
                    className="h-11 rounded-lg px-3 text-xs font-medium"
                  >
                    Workouts
                  </ToggleGroupItem>
                  <ToggleGroupItem
                    value="weights"
                    className="h-11 rounded-lg px-3 text-xs font-medium"
                  >
                    Weights
                  </ToggleGroupItem>
                </ToggleGroup>
              </div>

              <Card className="max-h-52 overflow-y-auto rounded-2xl border bg-card py-0 gap-0">
                {recordTab === "workouts" ? (
                  sortedWorkouts.length > 0 ? (
                    sortedWorkouts.map((entry, idx) => (
                      <Fragment key={entry.id || `${entry.d}-${idx}`}>
                        {idx > 0 && <Separator />}
                        <div className="flex items-center justify-between gap-2 px-3.5 py-2">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-medium text-foreground">
                              {formatLogEntryTitle(entry)}
                            </p>
                            <p className="truncate text-[11px] text-muted-foreground">
                              {new Date(entry.d).toLocaleDateString()} · {entry.sets} sets ·{" "}
                              {entry.reps} reps
                            </p>
                          </div>
                          {onDeleteLogEntry && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-11 rounded-xl px-3 text-xs font-medium text-destructive hover:text-destructive"
                              aria-label={`Delete ${formatLogEntryTitle(entry)}`}
                              onClick={() => {
                                onDeleteLogEntry({ id: entry.id, d: entry.d });
                                setFeedback("Workout record deleted.");
                              }}
                            >
                              Delete
                            </Button>
                          )}
                        </div>
                      </Fragment>
                    ))
                  ) : (
                    <p className="px-4 py-3 text-xs text-muted-foreground">
                      No workout records stored yet.
                    </p>
                  )
                ) : sortedWeights.length > 0 ? (
                  sortedWeights.map((entry: BodyWeightEntry, idx: number) => (
                    <Fragment key={entry.id}>
                      {idx > 0 && <Separator />}
                      <div className="flex items-center justify-between gap-2 px-3.5 py-2">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium text-foreground">
                            {formatWeight(entry.weight, weightUnit)}
                          </p>
                          <p className="truncate text-[11px] text-muted-foreground">
                            {new Date(entry.d).toLocaleDateString()}
                            {entry.note ? ` · ${entry.note}` : ""}
                          </p>
                        </div>
                        {onDeleteBodyWeight && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-11 rounded-xl px-3 text-xs font-medium text-destructive hover:text-destructive"
                            aria-label={`Delete weight entry ${formatWeight(entry.weight, weightUnit)}`}
                            onClick={() => {
                              onDeleteBodyWeight(entry.id);
                              setFeedback("Weight entry deleted.");
                            }}
                          >
                            Delete
                          </Button>
                        )}
                      </div>
                    </Fragment>
                  ))
                ) : (
                  <p className="px-4 py-3 text-xs text-muted-foreground">
                    No weight records stored yet.
                  </p>
                )}
              </Card>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">
                  Zero-knowledge cloud sync (Opt-in)
                </span>
                <span className="text-[11px] text-muted-foreground">
                  Device {getOrCreateDeviceId().slice(0, 6)}
                </span>
              </div>
              <Card className="rounded-2xl border bg-card p-3.5 gap-2.5">
                <ToggleGroup
                  type="single"
                  value={syncConfig.enabled ? "on" : "off"}
                  onValueChange={(val) => {
                    if (!val) return;
                    const next = { ...syncConfig, enabled: val === "on" };
                    setSyncConfig(next);
                    saveSyncConfig(next);
                  }}
                  aria-label="Zero-knowledge cloud sync"
                  className="w-full"
                >
                  <ToggleGroupItem value="off" className="h-11 flex-1 rounded-lg text-xs">
                    Local only (Off)
                  </ToggleGroupItem>
                  <ToggleGroupItem value="on" className="h-11 flex-1 rounded-lg text-xs">
                    Encrypted sync
                  </ToggleGroupItem>
                </ToggleGroup>
                {syncConfig.enabled && (
                  <div className="grid gap-2 pt-1">
                    <Input
                      type="url"
                      className="h-11 rounded-xl text-xs"
                      placeholder="Sync endpoint URL (e.g. /sync or WebDAV)"
                      value={syncConfig.endpointUrl}
                      onChange={(e) => {
                        const next = { ...syncConfig, endpointUrl: e.target.value };
                        setSyncConfig(next);
                        saveSyncConfig(next);
                      }}
                    />
                    <Input
                      type="password"
                      className="h-11 rounded-xl text-xs"
                      placeholder="Optional Bearer token"
                      value={syncConfig.authToken || ""}
                      onChange={(e) => {
                        const next = { ...syncConfig, authToken: e.target.value || undefined };
                        setSyncConfig(next);
                        saveSyncConfig(next);
                      }}
                    />
                    <Input
                      type="password"
                      className="h-11 rounded-xl text-xs"
                      placeholder="E2EE passphrase (session only)"
                      value={syncPassphrase}
                      onChange={(e) => {
                        setSyncPassphrase(e.target.value);
                        setSessionSyncPassphrase(e.target.value);
                      }}
                    />
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                      <span>
                        {syncConfig.lastSyncedAt
                          ? `Last synced ${new Date(syncConfig.lastSyncedAt).toLocaleTimeString()}`
                          : "Not synced yet"}
                      </span>
                      {hasPendingSync() && <span>Pending background sync</span>}
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-11 w-full rounded-xl text-xs font-semibold"
                      disabled={syncBusy}
                      onClick={async () => {
                        setSyncBusy(true);
                        try {
                          const { mergedState } = await pullAndMergeEncryptedSync(
                            state,
                            syncConfig,
                            syncPassphrase,
                          );
                          onApplySyncedState?.(mergedState);
                          const pushRes = await pushEncryptedSync(
                            mergedState,
                            syncConfig,
                            syncPassphrase,
                          );
                          setSyncConfig(getSyncConfig());
                          setFeedback(
                            pushRes.queuedOffline
                              ? "Offline: encrypted sync queued for Background Sync."
                              : "Encrypted sync complete (merged & uploaded).",
                          );
                        } catch (err) {
                          setFeedback(
                            err instanceof Error ? err.message : "Encrypted sync failed.",
                          );
                        } finally {
                          setSyncBusy(false);
                        }
                      }}
                    >
                      {syncBusy ? "Syncing..." : "Sync now (Pull, Merge & Push)"}
                    </Button>
                  </div>
                )}
              </Card>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                Backups, cache &amp; reset
              </span>
              <Card className="overflow-hidden rounded-2xl border bg-card py-0 gap-0">
                {onExportData && (
                  <>
                    <Button
                      type="button"
                      variant="ghost"
                      className="h-12 w-full justify-between rounded-none px-4 font-medium"
                      onClick={() => {
                        onExportData();
                        setFeedback("JSON backup downloaded.");
                      }}
                    >
                      <span>Export JSON backup</span>
                      <Icon name="right" size={16} />
                    </Button>
                    <Separator />
                    <Button
                      type="button"
                      variant="ghost"
                      className="h-12 w-full justify-between rounded-none px-4 font-medium"
                      onClick={() => {
                        setPassphrase("");
                        setEncryptError("");
                        setEncryptDialogOpen(true);
                      }}
                    >
                      <span>Export encrypted backup (.htfenc)</span>
                      <Icon name="right" size={16} />
                    </Button>
                    <Separator />
                  </>
                )}
                {onTriggerImport && (
                  <>
                    <Button
                      type="button"
                      variant="ghost"
                      className="h-12 w-full justify-between rounded-none px-4 font-medium"
                      onClick={onTriggerImport}
                    >
                      <span>Import backup (Merge or Replace)</span>
                      <Icon name="right" size={16} />
                    </Button>
                    <Separator />
                  </>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  className="h-12 w-full justify-between rounded-none px-4 font-medium"
                  onClick={async () => {
                    const count = await clearMediaCaches();
                    setFeedback(
                      count > 0
                        ? "Offline 3D & 2D media cache cleared. Workout data was kept."
                        : "Media cache is already empty.",
                    );
                  }}
                >
                  <span>Clear offline media cache</span>
                  <Icon name="right" size={16} />
                </Button>
                <Separator />
                <Button
                  type="button"
                  variant="ghost"
                  className="h-12 w-full justify-between rounded-none px-4 font-medium text-destructive hover:text-destructive"
                  onClick={() => setConfirmReset(true)}
                >
                  <span>Permanently delete all local data</span>
                  <Icon name="right" size={16} />
                </Button>
              </Card>
            </div>

            {feedback && (
              <p className="text-xs text-muted-foreground" role="status">
                {feedback}
              </p>
            )}
          </div>
        </DrawerContent>
      </Drawer>

      <AlertDialog open={encryptDialogOpen} onOpenChange={setEncryptDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Encrypt backup (.htfenc)</AlertDialogTitle>
            <AlertDialogDescription>
              Protect your workout and body data with AES-256-GCM encryption. If you forget this
              passphrase, the backup cannot be recovered.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="grid gap-2">
            <Input
              type="password"
              className="h-11 rounded-xl"
              placeholder="Enter passphrase (min 4 chars)"
              value={passphrase}
              onChange={(e) => {
                setEncryptError("");
                setPassphrase(e.target.value);
              }}
            />
            {encryptError && (
              <p className="text-xs text-destructive" role="alert">
                {encryptError}
              </p>
            )}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 rounded-xl font-medium">Cancel</AlertDialogCancel>
            <Button
              type="button"
              className="h-11 rounded-xl font-medium"
              onClick={async () => {
                try {
                  const plaintext = JSON.stringify(
                    { ...state, _version: STORAGE_VERSION },
                    null,
                    2,
                  );
                  const encrypted = await encryptBackupPayload(plaintext, passphrase);
                  const blob = new Blob([encrypted], { type: "application/json" });
                  const url = URL.createObjectURL(blob);
                  const anchor = document.createElement("a");
                  anchor.href = url;
                  anchor.download = `htf-backup-${dateKey(new Date())}.htfenc`;
                  document.body.appendChild(anchor);
                  anchor.click();
                  anchor.remove();
                  URL.revokeObjectURL(url);
                  setEncryptDialogOpen(false);
                  setPassphrase("");
                  setFeedback("Encrypted backup (.htfenc) downloaded.");
                } catch (err) {
                  setEncryptError(err instanceof Error ? err.message : "Could not encrypt backup.");
                }
              }}
            >
              Download .htfenc
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmReset} onOpenChange={setConfirmReset}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete all local data?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently erases your profile, workout history, body weight logs, and recovery
              backups from this browser. Export a backup first if you want to keep your history.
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
                setConfirmReset(false);
                onClose();
                onResetAll?.();
              }}
            >
              Delete everything
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
