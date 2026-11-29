import { EXERCISES } from "../../../data/training";

export const BODY_PARTS = [
  { name: "Chest", keywords: ["chest", "pectoral"] },
  { name: "Back", keywords: ["back", "lat", "trap"] },
  { name: "Shoulders", keywords: ["shoulder", "deltoid"] },
  { name: "Arms", keywords: ["bicep", "tricep", "forearm", "arm"] },
  { name: "Core", keywords: ["core", "abs", "oblique", "hip flexor"] },
  { name: "Legs", keywords: ["quad", "glute", "hamstring", "calf", "calves", "leg"] },
];

export const LEVEL_NAMES = { A: "Beginner", B: "Intermediate", C: "Advanced", D: "Ultra" };
export const TRACK_LEVELS = ["A", "B", "C", "D"];
export const KG_TO_LBS = 2.2046226218;
export const MIN_SAFE_GOAL_BMI = 16.5;

export function getMinimumSafeGoalWeightKg(heightCm) {
  const heightMeters = Number(heightCm) / 100;
  if (!Number.isFinite(heightMeters) || heightMeters <= 0) return 30;
  return Math.max(30, Math.round(MIN_SAFE_GOAL_BMI * heightMeters * heightMeters * 10) / 10);
}

export function parseTargetReps(target = "") {
  const matches = String(target).match(/\d+/g);
  return matches?.length ? Number(matches[0]) : 8;
}

export function parseUpperTargetReps(target = "") {
  const matches = String(target).match(/\d+/g);
  return matches?.length ? Number(matches[matches.length - 1]) : 8;
}

export function isTimedExercise(exercise) {
  return /sec/i.test(exercise?.target || "");
}

export function formatHeight(cm, unit = "cm") {
  if (!Number.isFinite(Number(cm)) || Number(cm) <= 0) return "—";
  if (unit === "ft / in") {
    const totalInches = Math.round(Number(cm) / 2.54);
    return `${Math.floor(totalInches / 12)} ft ${totalInches % 12} in`;
  }
  return `${Math.round(Number(cm))} cm`;
}

export function formatWeight(kg, unit = "kg") {
  if (!Number.isFinite(Number(kg)) || Number(kg) <= 0) return "—";
  if (unit === "lbs") {
    return `${Math.round(Number(kg) * KG_TO_LBS * 10) / 10} lbs`;
  }
  return `${Math.round(Number(kg) * 10) / 10} kg`;
}

export function getWeeklyStreak(log) {
  if (!Array.isArray(log) || !log.length) return 0;
  const activeWeeks = new Set(
    log
      .map((entry) => new Date(entry.d))
      .filter((date) => Number.isFinite(date.getTime()))
      .map((date) => startOfWeek(date).getTime()),
  );
  if (!activeWeeks.size) return 0;
  const currentWeek = startOfWeek(new Date());
  const cursor = new Date(currentWeek);
  if (!activeWeeks.has(cursor.getTime())) {
    cursor.setDate(cursor.getDate() - 7);
    if (!activeWeeks.has(cursor.getTime())) return 0;
  }
  let streak = 0;
  while (activeWeeks.has(cursor.getTime())) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 7);
  }
  return streak;
}

export function startOfWeek(date) {
  const value = new Date(date);
  value.setHours(0, 0, 0, 0);
  value.setDate(value.getDate() - ((value.getDay() + 6) % 7));
  return value;
}

export function dateKey(date) {
  const value = new Date(date);
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}

export function matchesBodyPart(part, muscle) {
  const value = muscle.toLowerCase();
  return part.keywords.some((keyword) => value.includes(keyword));
}

export function getMuscleTone(muscle = "") {
  const match = BODY_PARTS.find((part) => matchesBodyPart(part, muscle));
  return match ? match.name.toLowerCase() : "neutral";
}

export function exercisesForBodyPart(part) {
  return EXERCISES.filter((exercise) => exercise.muscles.some((muscle) => matchesBodyPart(part, muscle)));
}

export function getWeekNumber(startedAt) {
  const start = startOfWeek(startedAt);
  const current = startOfWeek(new Date());
  const startUtc = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  const currentUtc = Date.UTC(current.getFullYear(), current.getMonth(), current.getDate());
  return Math.max(1, Math.floor((currentUtc - startUtc) / 604800000) + 1);
}

export function getSuggestedDay(index, target) {
  const daySets = { 3: [0, 2, 4], 4: [0, 2, 4, 6], 5: [0, 1, 3, 5, 6], 6: [0, 1, 2, 4, 5, 6] };
  return (daySets[target] || daySets[3])[index] ?? 6;
}

export function formatPersonName(value = "") {
  return String(value)
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => (/[A-Z]/.test(part) ? part : `${part.charAt(0).toUpperCase()}${part.slice(1)}`))
    .join(" ");
}

export function estimateSessionMinutes(exercises = []) {
  if (!Array.isArray(exercises) || !exercises.length) return 0;
  const totalSeconds = exercises.reduce((sum, exercise) => {
    const sets = Math.max(1, Number(exercise?.setsCount) || 3);
    const targetVal = parseTargetReps(exercise?.target);
    const timed = isTimedExercise(exercise);
    const workPerSet = timed ? targetVal : Math.max(25, targetVal * 3);
    const restSeconds = Math.max(15, Number(exercise?.restSeconds) || 90);
    return sum + sets * workPerSet + Math.max(0, sets - 1) * restSeconds + 45;
  }, 0);
  return Math.max(5, Math.round(totalSeconds / 60));
}

export function getGreeting(name) {
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const firstName = formatPersonName(name).split(/\s+/)[0];
  return firstName ? `${greeting}, ${firstName}` : greeting;
}

export function formatElapsedTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
}
