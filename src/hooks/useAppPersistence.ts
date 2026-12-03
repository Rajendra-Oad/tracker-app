import { useCallback, useEffect, useRef, type Dispatch } from "react";
import { normalizeLoadedState, STORAGE_KEY, STORAGE_VERSION } from "../app/appState";
import { hydrateAppStateFromDb, persistAppStateToDb } from "../db/htfDb";
import type { AppAction, AppState } from "../types";

export function useAppPersistence({
  state,
  dispatch,
  onStorageError,
  onClearConsent,
}: {
  state: AppState;
  dispatch: Dispatch<AppAction>;
  onStorageError: (message: string) => void;
  onClearConsent: () => void;
}) {
  const skipNextPersistRef = useRef(false);
  const lastPersistedRef = useRef<string | null>(null);
  const dbHydratedRef = useRef(false);
  const syncChannelRef = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    let active = true;
    void hydrateAppStateFromDb().then((dbState) => {
      if (!active) return;
      dbHydratedRef.current = true;
      if (!dbState) return;
      const serialized = JSON.stringify({ ...dbState, _version: STORAGE_VERSION });
      if (serialized === lastPersistedRef.current) return;
      skipNextPersistRef.current = true;
      lastPersistedRef.current = serialized;
      dispatch({ type: "IMPORT_STATE", nextState: dbState });
    });
    return () => {
      active = false;
    };
  }, [dispatch]);

  useEffect(() => {
    if (state?._newerVersion) return;
    if (!dbHydratedRef.current) return;
    if (skipNextPersistRef.current) {
      skipNextPersistRef.current = false;
      return;
    }
    const serialized = JSON.stringify({ ...state, _version: STORAGE_VERSION });
    if (serialized === lastPersistedRef.current) return;
    lastPersistedRef.current = serialized;
    void persistAppStateToDb(state)
      .then(() => {
        onStorageError("");
        try {
          syncChannelRef.current?.postMessage({ type: "state-updated" });
        } catch {
          // Ignore BroadcastChannel errors
        }
      })
      .catch(() => {
        onStorageError("Progress can't be saved in this browser.");
      });
  }, [state, onStorageError]);

  useEffect(() => {
    if (typeof BroadcastChannel !== "undefined") {
      try {
        const channel = new BroadcastChannel("htf-sync");
        syncChannelRef.current = channel;
        channel.onmessage = (event) => {
          if (event.data?.type === "reset") {
            skipNextPersistRef.current = true;
            lastPersistedRef.current = null;
            onClearConsent();
            dispatch({ type: "RESET_ALL" });
            return;
          }
          if (event.data?.type === "state-updated") {
            void hydrateAppStateFromDb().then((dbState) => {
              if (!dbState) return;
              const serialized = JSON.stringify({ ...dbState, _version: STORAGE_VERSION });
              if (serialized === lastPersistedRef.current) return;
              skipNextPersistRef.current = true;
              lastPersistedRef.current = serialized;
              dispatch({ type: "IMPORT_STATE", nextState: dbState });
            });
          }
        };
      } catch {
        // Ignore BroadcastChannel unavailability
      }
    }

    const handleStorage = (event: StorageEvent) => {
      if (event.storageArea !== window.localStorage) return;
      if (event.key === null) {
        skipNextPersistRef.current = true;
        lastPersistedRef.current = null;
        onClearConsent();
        dispatch({ type: "RESET_ALL" });
        return;
      }
      if (event.key !== STORAGE_KEY) return;
      if (event.newValue === null) {
        if (dbHydratedRef.current) return;
        skipNextPersistRef.current = true;
        lastPersistedRef.current = null;
        dispatch({ type: "RESET_ALL" });
        return;
      }
      if (event.newValue === lastPersistedRef.current) return;
      try {
        const parsed: unknown = JSON.parse(event.newValue);
        const nextState = normalizeLoadedState(parsed);
        skipNextPersistRef.current = true;
        lastPersistedRef.current = event.newValue;
        dispatch({ type: "IMPORT_STATE", nextState });
      } catch {
        // Ignore malformed cross-tab storage payloads
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("storage", handleStorage);
      syncChannelRef.current?.close();
      syncChannelRef.current = null;
    };
  }, [dispatch, onClearConsent]);

  const notifyReset = useCallback(() => {
    skipNextPersistRef.current = true;
    lastPersistedRef.current = null;
    try {
      syncChannelRef.current?.postMessage({ type: "reset" });
    } catch {
      // Ignore BroadcastChannel errors
    }
  }, []);

  return { notifyReset };
}
