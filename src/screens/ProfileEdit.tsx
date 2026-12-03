import { useState, type ChangeEvent, type FormEvent } from "react";
import { Button } from "../components/ui/button";
import { Icon } from "../components/ui/Icon";
import { Input } from "../components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../components/ui/select";
import { SwipeAlertStack, type SwipeAlertItem } from "../components/ui/SwipeAlert";
import { ToggleGroup, ToggleGroupItem } from "../components/ui/toggle-group";
import { EQUIPMENT_OPTIONS } from "../data/training";
import {
  formatPersonName,
  getMinimumSafeGoalWeightKg,
  KG_TO_LBS,
} from "../features/dashboard/utils/dashboardUtils";
import { useRubberBand } from "../hooks/useRubberBand";
import { triggerHaptic } from "../lib/visualPreferences";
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
  equipment: Equipment[];
}

const FREQUENCY_OPTIONS = [
  { value: "3", label: "3 days" },
  { value: "4", label: "4 days" },
  { value: "5", label: "5 days" },
  { value: "6", label: "6 days" },
];

const OBJECTIVE_OPTIONS: Array<{ value: Objective; label: string }> = [
  { value: "muscle", label: "Build muscle" },
  { value: "fat-loss", label: "Burn fat" },
  { value: "strength", label: "Get stronger" },
  { value: "fitness", label: "Improve fitness" },
];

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
    equipment: profile?.equipment?.length ? profile.equipment : ["bodyweight"],
  });
  const [alerts, setAlerts] = useState<SwipeAlertItem[]>([]);
  const [invalidField, setInvalidField] = useState<string | null>(null);
  const [errorTick, setErrorTick] = useState(0);
  const dismissAlert = (id: string) => setAlerts((value) => value.filter((item) => item.id !== id));
  const setError = (message: string, field: string | null = null) => {
    if (!message) {
      setAlerts([]);
      setInvalidField(null);
      return;
    }
    setInvalidField(field);
    setErrorTick((tick) => tick + 1);
    triggerHaptic([18, 30, 24]);
    const id = `${Date.now()}-${Math.random()}`;
    setAlerts((value) => [...value.slice(-2), { id, message }]);
    window.setTimeout(() => dismissAlert(id), 4500);
  };

  const update = (key: keyof ProfileEditDraft) => (event: ChangeEvent<HTMLInputElement>) => {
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
      equipment: draft.equipment.includes("bodyweight")
        ? draft.equipment
        : (["bodyweight", ...draft.equipment] as Equipment[]),
    };

    const parsed = ProfileSchema.safeParse(candidateProfile);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const field = String(issue?.path[0] || "") || null;
      setError(issue?.message || "Please check your profile details.", field);
      return;
    }

    const minSafeGoalKg = getMinimumSafeGoalWeightKg(heightCm);
    if (goalW < minSafeGoalKg) {
      const displayMin =
        weightUnit === "lbs"
          ? `${Math.round(minSafeGoalKg * KG_TO_LBS * 10) / 10} lbs`
          : `${minSafeGoalKg} kg`;
      setError(
        `Goal weight is unrealistically low for your height. Enter at least ${displayMin}.`,
        "goalW",
      );
      return;
    }
    if (draft.objective === "fat-loss" && goalW >= weight) {
      setError("Goal weight must be below your current weight for fat loss.", "goalW");
      return;
    }

    onSave(parsed.data);
  };

  const rubberRef = useRubberBand<HTMLElement>();

  return (
    <main ref={rubberRef} className="mobile-profile-edit-shell rubber-section">
      <header className="flex min-h-12 items-center gap-3">
        <Button
          type="button"
          size="icon"
          variant="outline"
          className="h-11 w-11 shrink-0 rounded-xl"
          aria-label="Back to profile"
          onClick={onBack}
        >
          <Icon name="left" size={18} />
        </Button>
        <div className="min-w-0 flex-1">
          <span className="block text-xs text-muted-foreground">Your account</span>
          <h1 className="truncate text-lg font-bold tracking-tight text-foreground">
            Edit profile
          </h1>
        </div>
        <Button
          type="submit"
          form="profile-edit-form"
          size="sm"
          className="h-11 shrink-0 rounded-xl px-4 text-xs font-semibold"
        >
          Save
        </Button>
      </header>
      <form id="profile-edit-form" className="mobile-profile-edit-form" onSubmit={save} noValidate>
        <p className="text-xs text-muted-foreground">Update your details in one place.</p>
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">Name</span>
          <Input
            className="h-11 rounded-xl border-border bg-surface px-3 text-sm dark:bg-surface"
            value={draft.name}
            onChange={update("name")}
            autoComplete="name"
            aria-invalid={invalidField === "name" || undefined}
            data-shake={errorTick % 2 === 0 ? "a" : "b"}
          />
        </label>
        <div className="mobile-profile-edit-unit-row">
          <span className="text-xs font-medium text-muted-foreground">Height</span>
          <ToggleGroup
            type="single"
            value={heightUnit}
            onValueChange={(value) => {
              if (value) switchHeightUnit(value as HeightUnit);
            }}
            aria-label="Height unit"
          >
            <ToggleGroupItem value="cm" className="h-11 rounded-lg px-3 text-xs font-medium">
              cm
            </ToggleGroupItem>
            <ToggleGroupItem value="ft / in" className="h-11 rounded-lg px-3 text-xs font-medium">
              ft/in
            </ToggleGroupItem>
          </ToggleGroup>
        </div>
        <div className="mobile-profile-edit-grid">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">Age</span>
            <Input
              className="h-11 rounded-xl border-border bg-surface px-3 text-sm dark:bg-surface"
              type="text"
              inputMode="numeric"
              value={draft.age}
              onChange={update("age")}
              aria-invalid={invalidField === "age" || undefined}
              data-shake={errorTick % 2 === 0 ? "a" : "b"}
            />
          </label>
          {heightUnit === "cm" ? (
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-muted-foreground">Height (cm)</span>
              <Input
                className="h-11 rounded-xl border-border bg-surface px-3 text-sm dark:bg-surface"
                type="text"
                inputMode="numeric"
                value={draft.heightCm}
                onChange={update("heightCm")}
                aria-invalid={invalidField === "height" || undefined}
                data-shake={errorTick % 2 === 0 ? "a" : "b"}
              />
            </label>
          ) : (
            <div className="mobile-height-imperial">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">Height (ft)</span>
                <Input
                  className="h-11 rounded-xl border-border bg-surface px-3 text-sm dark:bg-surface"
                  type="text"
                  inputMode="numeric"
                  value={draft.heightFt}
                  onChange={update("heightFt")}
                  aria-invalid={invalidField === "height" || undefined}
                  data-shake={errorTick % 2 === 0 ? "a" : "b"}
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">in</span>
                <Input
                  className="h-11 rounded-xl border-border bg-surface px-3 text-sm dark:bg-surface"
                  type="text"
                  inputMode="numeric"
                  value={draft.heightIn}
                  onChange={update("heightIn")}
                  aria-invalid={invalidField === "height" || undefined}
                  data-shake={errorTick % 2 === 0 ? "a" : "b"}
                />
              </label>
            </div>
          )}
        </div>
        <div className="mobile-profile-edit-unit-row">
          <span className="text-xs font-medium text-muted-foreground">Weight</span>
          <ToggleGroup
            type="single"
            value={weightUnit}
            onValueChange={(value) => {
              if (value) switchWeightUnit(value as WeightUnit);
            }}
            aria-label="Weight unit"
          >
            <ToggleGroupItem value="kg" className="h-11 rounded-lg px-3 text-xs font-medium">
              kg
            </ToggleGroupItem>
            <ToggleGroupItem value="lbs" className="h-11 rounded-lg px-3 text-xs font-medium">
              lbs
            </ToggleGroupItem>
          </ToggleGroup>
        </div>
        <div className="mobile-profile-edit-grid">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">Weight ({weightUnit})</span>
            <Input
              className="h-11 rounded-xl border-border bg-surface px-3 text-sm dark:bg-surface"
              type="text"
              inputMode="decimal"
              value={draft.weight}
              onChange={update("weight")}
              aria-invalid={invalidField === "weight" || undefined}
              data-shake={errorTick % 2 === 0 ? "a" : "b"}
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">
              Goal weight ({weightUnit})
            </span>
            <Input
              className="h-11 rounded-xl border-border bg-surface px-3 text-sm dark:bg-surface"
              type="text"
              inputMode="decimal"
              value={draft.goalW}
              onChange={update("goalW")}
              aria-invalid={invalidField === "goalW" || undefined}
              data-shake={errorTick % 2 === 0 ? "a" : "b"}
            />
          </label>
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">Training days per week</span>
          <Select
            items={FREQUENCY_OPTIONS}
            value={String(draft.frequency)}
            onValueChange={(value) => {
              if (!value) return;
              setError("");
              setDraft((prev) => ({ ...prev, frequency: value }));
            }}
          >
            <SelectTrigger className="h-11 w-full rounded-xl border-border bg-surface px-3 text-sm font-normal text-text dark:bg-surface dark:hover:bg-surface-raised">
              <SelectValue placeholder="Select training days" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {FREQUENCY_OPTIONS.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">Goal</span>
          <Select
            items={OBJECTIVE_OPTIONS}
            value={draft.objective}
            onValueChange={(value) => {
              if (!value) return;
              setError("");
              setDraft((prev) => ({ ...prev, objective: value as Objective }));
            }}
          >
            <SelectTrigger className="h-11 w-full rounded-xl border-border bg-surface px-3 text-sm font-normal text-text dark:bg-surface dark:hover:bg-surface-raised">
              <SelectValue placeholder="Select goal" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {OBJECTIVE_OPTIONS.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </label>
        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-muted-foreground">Available equipment</span>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Available equipment">
            {EQUIPMENT_OPTIONS.map((opt) => {
              const selected = opt.id === "bodyweight" || draft.equipment.includes(opt.id);
              return (
                <Button
                  key={opt.id}
                  type="button"
                  variant={selected ? "default" : "outline"}
                  aria-pressed={selected}
                  disabled={opt.id === "bodyweight"}
                  className="h-auto min-h-11 flex-col items-start justify-center gap-0.5 rounded-xl px-3 py-2 text-left"
                  onClick={() => {
                    if (opt.id === "bodyweight") return;
                    setError("");
                    setDraft((prev) => {
                      const has = prev.equipment.includes(opt.id);
                      const next = has
                        ? prev.equipment.filter((id) => id !== opt.id)
                        : [...prev.equipment, opt.id];
                      return {
                        ...prev,
                        equipment: next.includes("bodyweight")
                          ? next
                          : (["bodyweight", ...next] as Equipment[]),
                      };
                    });
                  }}
                >
                  <span className="text-xs font-semibold">{opt.label}</span>
                  <span
                    className={`text-[11px] font-normal ${selected ? "text-primary-foreground/80" : "text-muted-foreground"}`}
                  >
                    {opt.hint}
                  </span>
                </Button>
              );
            })}
          </div>
        </div>
      </form>
      <SwipeAlertStack alerts={alerts} onDismiss={dismissAlert} />
    </main>
  );
}
