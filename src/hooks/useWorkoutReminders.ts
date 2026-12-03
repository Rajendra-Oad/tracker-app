import { useEffect } from "react";
import { dateKey } from "../features/dashboard/utils/dashboardUtils";
import type { LogEntry, Profile } from "../types";

export function useWorkoutReminders(profile: Profile | null | undefined, log: LogEntry[]): void {
  const reminderTime = profile?.reminderTime;
  const scheduleDays = profile?.scheduleDays;

  useEffect(() => {
    if (
      !reminderTime ||
      typeof Notification === "undefined" ||
      Notification.permission !== "granted"
    ) {
      return undefined;
    }

    const checkReminder = () => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
      if (hhmm < reminderTime) return;
      const todayStr = dateKey(now);
      const notifyKey = `htf-notified-${todayStr}`;
      try {
        if (window.localStorage.getItem(notifyKey) === "1") return;
        const todayIdx = (now.getDay() + 6) % 7;
        const isScheduled =
          Array.isArray(scheduleDays) && scheduleDays.length > 0
            ? scheduleDays.includes(todayIdx)
            : true;
        const doneToday = log.some((entry) => dateKey(entry.d) === todayStr);
        if (isScheduled && !doneToday) {
          window.localStorage.setItem(notifyKey, "1");
          new Notification("HTF Workout Reminder", {
            body: "Time for today's strength session.",
            icon: "/icon-192.png",
          });
        }
      } catch {
        // Ignore notification errors
      }
    };

    checkReminder();
    const id = window.setInterval(checkReminder, 60_000);
    return () => window.clearInterval(id);
  }, [reminderTime, scheduleDays, log]);
}
