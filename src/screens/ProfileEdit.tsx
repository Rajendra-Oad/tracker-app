import { useState, type ChangeEvent, type FormEvent } from "react";
import { Icon } from "../components/ui/Icon";
import { SwipeAlertStack, type SwipeAlertItem } from "../components/ui/SwipeAlert";
import { ALL_EQUIPMENT, EQUIPMENT_OPTIONS } from "../data/training";
import {
  formatPersonName,
  getMinimumSafeGoalWeightKg,
  KG_TO_LBS,
} from "../features/dashboard/utils/dashboardUtils";
import { ProfileSchema } from "../schemas/profile";
import type { Equipment, Gender, Goal, HeightUnit, Objective, Profile, WeightUnit } from "../types";

interface ProfileEditDraft {
  name: string;
  age: string | number;
  heightCm: string;
  heightFt: string;
  heightIn: string;
  weight: string;
  goalW: string;
  frequency: string | number;
  gender: Gender;
  objective: Objective;
}

export function ProfileEdit({
  profile,
  onBack,
  onSave,
}: {
  profile: Profile;
  onBack: () => void;
  onSave: (nextProfile: Profile) => void;
}) {
  const initialHeightUnit: HeightUnit = profile?.heightUnit === "ft / in" ? "ft / in" : "cm";
  const initialWeightUnit: WeightUnit = profile?.weightUnit === "lbs" ? "lbs" : "kg";
  const cmToFeetInches = (cm: number | string) => {
    const totalInches = Math.round((Number(cm) || 175) / 2.54);
    return { feet: String(Math.floor(totalInches / 12)), inches: String(totalInches % 12) };
  };
  const initialFeetInches = cmToFeetInches(profile?.height || 175);
  const toDisplayWeight = (kg: number | string, unit: WeightUnit) => {
    const num = Number(kg);
    if (!Number.isFinite(num)) return "";
    return unit === "lbs"
      ? String(Math.round(num * KG_TO_LBS * 10) / 10)
      : String(Math.round(num * 10) / 10);
  };

  const [heightUnit, setHeightUnit] = useState<HeightUnit>(initialHeightUnit);
  const [weightUnit, setWeightUnit] = useState<WeightUnit>(initialWeightUnit);
  const [equipment, setEquipment] = useState<Equipment[]>(
    profile?.equipment?.length ? profile.equipment : [...ALL_EQUIPMENT],
  );
  const [draft, setDraft] = useState<ProfileEditDraft>({
    name: profile?.name || "",
    age: profile?.age || "",
    heightCm: String(Math.round(Number(profile?.height) || 175)),
    heightFt: initialFeetInches.feet,
    heightIn: initialFeetInches.inches,
    weight: toDisplayWeight(profile?.weight || 70, initialWeightUnit),
    goalW: toDisplayWeight(profile?.goalW || 75, initialWeightUnit),
    frequency: profile?.frequency || 3,
    gender: profile?.gender || "male",
    objective: profile?.objective || "muscle",
  });
  const [alerts, setAlerts] = useState<SwipeAlertItem[]>([]);
  const dismissAlert = (id: string) => setAlerts((value) => value.filter((item) => item.id !== id));
  const setError = (message: string) => {
    if (!message) {
      setAlerts([]);
      return;
    }
    const id = `${Date.now()}-${Math.random()}`;
    setAlerts((value) => [...value.slice(-2), { id, message }]);
    window.setTimeout(() => dismissAlert(id), 4500);
  };

  const update =
    (key: keyof ProfileEditDraft) => (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      setError("");
      setDraft((value) => ({ ...value, [key]: event.target.value }));
    };

  const switchHeightUnit = (nextUnit: HeightUnit) => {
    if (nextUnit === heightUnit) return;
    setError("");
    if (nextUnit === "ft / in") {
      const converted = cmToFeetInches(draft.heightCm);
      setDraft((value) => ({ ...value, heightFt: converted.feet, heightIn: converted.inches }));
    } else {
      const cm = Math.round(
        ((Number(draft.heightFt) || 0) * 12 + (Number(draft.heightIn) || 0)) * 2.54,
      );
      setDraft((value) => ({ ...value, heightCm: String(Math.min(220, Math.max(120, cm))) }));
    }
    setHeightUnit(nextUnit);
  };

  const switchWeightUnit = (nextUnit: WeightUnit) => {
    if (nextUnit === weightUnit) return;
    setError("");
    const convert = (val: string) => {
      const num = Number(val);
      if (!Number.isFinite(num) || num <= 0) return val;
      const converted = nextUnit === "lbs" ? num * KG_TO_LBS : num / KG_TO_LBS;
      return String(Math.round(converted * 10) / 10);
    };
    setDraft((value) => ({ ...value, weight: convert(value.weight), goalW: convert(value.goalW) }));
    setWeightUnit(nextUnit);
  };

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const ageVal = Number(draft.age);
    const heightCm =
      heightUnit === "ft / in"
        ? Math.round(((Number(draft.heightFt) || 0) * 12 + (Number(draft.heightIn) || 0)) * 2.54)
        : Math.round(Number(draft.heightCm));
    const rawWeight = Number(draft.weight);
    const rawGoalW = Number(draft.goalW);
    const weight = weightUnit === "lbs" ? Math.round((rawWeight / KG_TO_LBS) * 10) / 10 : rawWeight;
    const goalW = weightUnit === "lbs" ? Math.round((rawGoalW / KG_TO_LBS) * 10) / 10 : rawGoalW;
    const goal: Goal =
      draft.objective === "fat-loss"
        ? "lose"
        : draft.objective === "muscle"
          ? goalW < weight
            ? "recomp"
            : "gain"
          : goalW > weight
            ? "gain"
            : goalW < weight
              ? "lose"
              : "maintain";

    const candidateProfile = {
      ...profile,
      name: formatPersonName(draft.name),
      age: Number.isFinite(ageVal) ? Math.round(ageVal) : NaN,
      height: heightCm,
      heightUnit,
      weight,
      goalW,
      weightUnit,
      goal,
      frequency: Number(draft.frequency),
      gender: draft.gender,
      objective: draft.objective,
      equipment,
    };

    const parsed = ProfileSchema.safeParse(candidateProfile);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || "Please check your profile details.");
      return;
    }

    const minSafeGoalKg = getMinimumSafeGoalWeightKg(heightCm);
    if (goalW < minSafeGoalKg) {
      const displayMin =
        weightUnit === "lbs"
          ? `${Math.round(minSafeGoalKg * KG_TO_LBS * 10) / 10} lbs`
          : `${minSafeGoalKg} kg`;
      setError(`Goal weight is unrealistically low for your height. Enter at least ${displayMin}.`);
      return;
    }
    if (draft.objective === "fat-loss" && goalW >= weight) {
      setError("Goal weight must be below your current weight for fat loss.");
      return;
    }

    onSave(parsed.data);
  };

  return (
    <main className="mobile-profile-edit-shell">
      <header className="mobile-flow-header">
        <button
          type="button"
          className="mobile-back-button"
          aria-label="Back to profile"
          onClick={onBack}
        >
          <Icon name="left" size={22} />
        </button>
        <div>
          <span>Your account</span>
          <h1>Edit profile</h1>
        </div>
      </header>
      <form className="mobile-profile-edit-form" onSubmit={save} noValidate>
        <p className="mobile-flow-copy">Update your details in one place.</p>
        <label>
          <span>Name</span>
          <input value={draft.name} onChange={update("name")} autoComplete="name" />
        </label>
        <div className="mobile-profile-edit-unit-row">
          <span>Height</span>
          <div
            className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-1"
            role="group"
            aria-label="Height unit"
          >
            {(["cm", "ft / in"] as HeightUnit[]).map((unit) => (
              <button
                type="button"
                key={unit}
                aria-pressed={heightUnit === unit}
                className={`min-h-8 rounded-lg px-3 text-xs font-extrabold ${heightUnit === unit ? "bg-[var(--accent)] text-[var(--accent-ink)]" : "bg-transparent text-[var(--muted)]"}`}
                onClick={() => switchHeightUnit(unit)}
              >
                {unit}
              </button>
            ))}
          </div>
        </div>
        <div className="mobile-profile-edit-grid">
          <label>
            <span>Age</span>
            <input type="number" min="13" max="90" value={draft.age} onChange={update("age")} />
          </label>
          {heightUnit === "cm" ? (
            <label>
              <span>Height (cm)</span>
              <input
                type="number"
                min="120"
                max="220"
                value={draft.heightCm}
                onChange={update("heightCm")}
              />
            </label>
          ) : (
            <div className="mobile-height-imperial">
              <label>
                <span>Height (ft)</span>
                <input
                  type="number"
                  min="3"
                  max="7"
                  value={draft.heightFt}
                  onChange={update("heightFt")}
                />
              </label>
              <label>
                <span>in</span>
                <input
                  type="number"
                  min="0"
                  max="11"
                  value={draft.heightIn}
                  onChange={update("heightIn")}
                />
              </label>
            </div>
          )}
        </div>
        <div className="mobile-profile-edit-unit-row">
          <span>Weight</span>
          <div
            className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-1"
            role="group"
            aria-label="Weight unit"
          >
            {(["kg", "lbs"] as WeightUnit[]).map((unit) => (
              <button
                type="button"
                key={unit}
                aria-pressed={weightUnit === unit}
                className={`min-h-8 rounded-lg px-3 text-xs font-extrabold ${weightUnit === unit ? "bg-[var(--accent)] text-[var(--accent-ink)]" : "bg-transparent text-[var(--muted)]"}`}
                onClick={() => switchWeightUnit(unit)}
              >
                {unit}
              </button>
            ))}
          </div>
        </div>
        <div className="mobile-profile-edit-grid">
          <label>
            <span>Weight ({weightUnit})</span>
            <input
              type="number"
              step="0.1"
              min={weightUnit === "lbs" ? 55 : 25}
              max={weightUnit === "lbs" ? 550 : 250}
              value={draft.weight}
              onChange={update("weight")}
            />
          </label>
          <label>
            <span>Goal weight ({weightUnit})</span>
            <input
              type="number"
              step="0.1"
              min={weightUnit === "lbs" ? 55 : 25}
              max={weightUnit === "lbs" ? 550 : 250}
              value={draft.goalW}
              onChange={update("goalW")}
            />
          </label>
        </div>
        <label>
          <span>Training days per week</span>
          <select value={draft.frequency} onChange={update("frequency")}>
            {[3, 4, 5, 6].map((value) => (
              <option key={value} value={value}>
                {value} days
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Goal</span>
          <select value={draft.objective} onChange={update("objective")}>
            <option value="muscle">Build muscle</option>
            <option value="fat-loss">Burn fat</option>
            <option value="strength">Get stronger</option>
            <option value="fitness">Improve fitness</option>
          </select>
        </label>
        <div className="setup-equipment-group" role="group" aria-label="Available equipment">
          <span className="setup-equipment-label">Available equipment</span>
          <div className="setup-equipment-chips">
            {EQUIPMENT_OPTIONS.map((item) => {
              const selected = item.id === "bodyweight" || equipment.includes(item.id);
              return (
                <button
                  type="button"
                  key={item.id}
                  aria-pressed={selected}
                  disabled={item.id === "bodyweight"}
                  className={`setup-equipment-chip ${selected ? "on" : ""}`}
                  onClick={() => {
                    setEquipment((prev) =>
                      prev.includes(item.id)
                        ? prev.filter((eq) => eq !== item.id)
                        : [...prev, item.id],
                    );
                  }}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
        <div className="mobile-profile-edit-actions">
          <button type="button" className="secondary full" onClick={onBack}>
            Cancel
          </button>
          <button type="submit" className="primary full">
            Save changes
          </button>
        </div>
      </form>
      <SwipeAlertStack alerts={alerts} onDismiss={dismissAlert} />
    </main>
  );
}
