import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { ALL_EQUIPMENT, EQUIPMENT_OPTIONS } from "../../data/training";
import {
  formatPersonName,
  getMinimumSafeGoalWeightKg,
  KG_TO_LBS,
} from "../../features/dashboard/utils/dashboardUtils";
import { buildPersonalizedSessionPlans } from "../../features/workout/utils/workoutSession";
import { ProfileSchema } from "../../schemas/profile";
import type {
  AppState,
  Equipment,
  Gender,
  Goal,
  HeightUnit,
  Level,
  Objective,
  Profile,
  ProfileDraft,
  WeightUnit,
} from "../../types";

const LEVELS: Level[] = ["A", "B", "C", "D"];
const LEVEL_NAMES: Record<Level, string> = {
  A: "Beginner",
  B: "Intermediate",
  C: "Advanced",
  D: "Ultra",
};

interface SetupDraftState {
  name: string;
  gender: Gender;
  frequency: string;
  objective: Objective;
  age: string;
  height: string;
  weight: string;
  goalW: string;
  goal: Goal;
  plan: number;
  heightUnit?: HeightUnit;
  weightUnit?: WeightUnit;
}

interface RulerDragState {
  pointerId: number;
  key: string;
  startX: number;
  rectLeft: number;
  rectWidth: number;
  startValue: number;
  value: number;
  min: number;
  max: number;
  inputStep: number;
  tickStep: number;
  tickPx: number;
  onChange: (value: string) => void;
  moved: boolean;
}

interface RulerConfig {
  label: string;
  key: string;
  min: number;
  max: number;
  unit: string;
  value: number | string;
  displayValue: string;
  valueText?: string;
  inputStep?: number;
  tickStep?: number;
  tickPx?: number;
  majorEvery?: number;
  midEvery?: number;
  onChange: (value: string) => void;
  switcher?: ReactNode;
  tickLabel?: (mark: number) => string | number;
}

function ChoiceCard({
  selected,
  title,
  subtitle,
  tall = false,
  onClick,
}: {
  selected: boolean;
  title: string;
  subtitle: string;
  tall?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={`setup-choice${tall ? " setup-choice-tall" : ""}${selected ? " on" : ""}`}
      onClick={onClick}
    >
      <span className="setup-choice-copy">
        <b>{title}</b>
        <small>{subtitle}</small>
      </span>
      <span className="setup-choice-check" aria-hidden="true">
        ✓
      </span>
    </button>
  );
}

export function ProfileSetup({
  state,
  setState,
  onCancel,
  onComplete,
  nameOnly = false,
}: {
  state: AppState;
  setState: (updater: (prev: AppState) => AppState) => void;
  onCancel?: () => void;
  onComplete?: () => void;
  nameOnly?: boolean;
}) {
  const [step, setStep] = useState<number>(nameOnly ? 1 : state.profileStep || 1);
  const [draft, setDraft] = useState<SetupDraftState>({
    gender: state.profile?.gender || "male",
    frequency: String(state.profile?.frequency || 3),
    objective: state.profile?.objective || "muscle",
    age: String(state.profile?.age || 25),
    height: String(state.profile?.height || 175),
    weight: String(state.profile?.weight || 70),
    goalW: String(state.profile?.goalW || 75),
    goal: state.profile?.goal || "gain",
    plan: 0,
    ...(state.profileDraft || {}),
    name:
      typeof state.profileDraft?.name === "string"
        ? state.profileDraft.name
        : state.profile?.name || "",
  });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [direction, setDirection] = useState<"forward" | "back">("forward");
  const [heightUnit, setHeightUnit] = useState<HeightUnit>(state.profileDraft?.heightUnit || "cm");
  const [weightUnit, setWeightUnit] = useState<WeightUnit>(state.profileDraft?.weightUnit || "kg");
  const [equipment, setEquipment] = useState<Equipment[]>(
    state.profileDraft?.equipment?.length
      ? state.profileDraft.equipment
      : state.profile?.equipment?.length
        ? state.profile.equipment
        : [...ALL_EQUIPMENT],
  );
  const [rulerDirections, setRulerDirections] = useState<Record<string, "increase" | "decrease">>(
    {},
  );
  const [activeRulerKey, setActiveRulerKey] = useState<string | null>(null);
  const [liveOffsets, setLiveOffsets] = useState<Record<string, number>>({});
  const rulerDrag = useRef<RulerDragState | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const clearFieldError = (key: string) => {
    setFieldErrors((current) => {
      if (!(key in current)) return current;
      const nextErrors = { ...current };
      delete nextErrors[key];
      return nextErrors;
    });
  };

  const keepNameInputVisible = () => {
    window.setTimeout(
      () =>
        nameInputRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "center",
          inline: "nearest",
        }),
      120,
    );
  };

  useEffect(() => {
    const persistedDraft: ProfileDraft = { ...draft, heightUnit, weightUnit };
    setState((value) => {
      if (
        value.profileStep === step &&
        JSON.stringify(value.profileDraft) === JSON.stringify(persistedDraft)
      )
        return value;
      return { ...value, profileStep: step, profileDraft: persistedDraft };
    });
  }, [draft, heightUnit, weightUnit, setState, step]);

  const goBack = () => {
    setFieldErrors({});
    if (step === 1) {
      onCancel?.();
      return;
    }
    setDirection("back");
    setStep((value) => Math.max(1, value - 1));
  };

  const next = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const persistedDraft: ProfileDraft = { ...draft, heightUnit, weightUnit };
    if (step === 1) {
      const nameCheck = ProfileSchema.shape.name.safeParse(draft.name);
      if (!nameCheck.success) {
        setFieldErrors({
          name: nameCheck.error.issues[0]?.message || "Enter your name to continue.",
        });
        nameInputRef.current?.focus();
        return;
      }
    }
    if (nameOnly) {
      setState((value) => ({
        ...value,
        profile: value.profile
          ? { ...value.profile, name: formatPersonName(draft.name) }
          : value.profile,
        profileDraft: null,
        profileStep: null,
      }));
      onComplete?.();
      return;
    }
    if (step === 4) {
      const step4Check = ProfileSchema.pick({ age: true, height: true }).safeParse({
        age: Number(draft.age),
        height: Number(draft.height),
      });
      if (!step4Check.success) {
        const nextErrors: Record<string, string> = {};
        for (const issue of step4Check.error.issues) {
          const field = String(issue.path[0] || "");
          if (field && !nextErrors[field]) nextErrors[field] = issue.message;
        }
        setFieldErrors(nextErrors);
        return;
      }
    }
    if (step === 5) {
      const weight = +draft.weight;
      const goalW = +draft.goalW;
      const minGoalKg = getMinimumSafeGoalWeightKg(+draft.height);
      const nextErrors: Record<string, string> = {};
      const step5Check = ProfileSchema.pick({ weight: true, goalW: true }).safeParse({
        weight,
        goalW,
      });
      if (!step5Check.success) {
        for (const issue of step5Check.error.issues) {
          const field = String(issue.path[0] || "");
          if (field && !nextErrors[field]) nextErrors[field] = issue.message;
        }
      }
      if (!nextErrors.goalW && goalW < minGoalKg) {
        const minLabel =
          weightUnit === "lbs"
            ? `${(Math.round(minGoalKg * KG_TO_LBS * 10) / 10).toFixed(1)} lbs`
            : `${minGoalKg.toFixed(1)} kg`;
        nextErrors.goalW = `Goal weight is too low for your height (minimum ${minLabel}).`;
      } else if (
        !nextErrors.goalW &&
        (draft.objective === "fat-loss" || draft.goal === "lose") &&
        goalW >= weight
      ) {
        nextErrors.goalW = "Goal weight must be below your current weight for fat loss.";
      }
      if (Object.keys(nextErrors).length) {
        setFieldErrors(nextErrors);
        return;
      }
    }
    setFieldErrors({});
    if (step < 6) {
      const nextStep = step + 1;
      setDirection("forward");
      setStep(nextStep);
      setState((value) => ({ ...value, profileStep: nextStep, profileDraft: persistedDraft }));
      return;
    }
    const weight = +draft.weight;
    const goalW = +draft.goalW;
    const resolvedGoal: Goal =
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
      name: formatPersonName(draft.name),
      age: +draft.age,
      weight,
      goalW,
      goal: resolvedGoal,
      gender: draft.gender,
      frequency: +draft.frequency,
      objective: draft.objective,
      height: +draft.height,
      heightUnit,
      weightUnit,
      equipment,
      planStartedAt: state.profile?.planStartedAt || Date.now(),
    };
    const parsedProfile = ProfileSchema.safeParse(candidateProfile);
    if (!parsedProfile.success) {
      setFieldErrors({
        name: parsedProfile.error.issues[0]?.message || "Check your profile details.",
      });
      return;
    }
    const profile: Profile = parsedProfile.data;
    const personalized = buildPersonalizedSessionPlans({
      frequency: profile.frequency,
      objective: profile.objective,
      equipment: profile.equipment,
    });
    setState((value) => ({
      ...value,
      profile,
      track: LEVELS[draft.plan] || "A",
      planIds: personalized.planIds,
      sessionPlans: personalized.sessionPlans,
      planOverrides: personalized.planOverrides,
      profileDraft: null,
      profileStep: null,
    }));
    onComplete?.();
  };

  const titles = [
    "What should we call you?",
    "Training rhythm",
    "Your focus",
    "Basic details",
    "Your weight",
    "Exercise level",
  ];
  function updateUnit<U extends HeightUnit | WeightUnit>(
    key: "height" | "weight",
    setUnit: (unit: U) => void,
    unit: U,
  ) {
    setUnit(unit);
    setDraft((value) => ({
      ...value,
      [key]: value[key],
      ...(key === "height"
        ? { heightUnit: unit as HeightUnit }
        : { weightUnit: unit as WeightUnit }),
    }));
  }
  function unitToggle<U extends HeightUnit | WeightUnit>(
    value: U,
    setValue: (unit: U) => void,
    options: U[],
    draftKey: "height" | "weight",
  ) {
    return (
      <div
        className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-1"
        role="group"
        aria-label={`${draftKey} unit`}
      >
        {options.map((option) => (
          <button
            type="button"
            key={option}
            aria-pressed={value === option}
            className={`min-h-9 rounded-lg px-3 text-xs font-extrabold transition-colors duration-200 ${value === option ? "bg-[var(--accent)] text-[var(--accent-ink)]" : "bg-transparent text-[var(--muted)]"}`}
            onClick={() =>
              updateUnit(draftKey === "height" ? "height" : "weight", setValue, option)
            }
          >
            {option}
          </button>
        ))}
      </div>
    );
  }
  const roundStep = (val: number, stepSize: number) => {
    const decimals = stepSize < 1 ? 1 : 0;
    return Number((Math.round(val / stepSize) * stepSize).toFixed(decimals));
  };

  const updateRuler = (
    key: string,
    value: string,
    onChange: (val: string) => void,
    prevValue: number,
  ) => {
    setRulerDirections((current) => {
      const previous = Number(prevValue);
      const nextVal = Number(value);
      return nextVal === previous
        ? current
        : { ...current, [key]: nextVal > previous ? "increase" : "decrease" };
    });
    onChange(value);
  };

  const beginRulerDrag = (
    event: ReactPointerEvent<HTMLDivElement>,
    {
      key,
      value,
      min,
      max,
      inputStep,
      tickStep,
      tickPx,
      onChange,
    }: {
      key: string;
      value: number;
      min: number;
      max: number;
      inputStep: number;
      tickStep: number;
      tickPx: number;
      onChange: (value: string) => void;
    },
  ) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    setActiveRulerKey(key);
    rulerDrag.current = {
      pointerId: event.pointerId,
      key,
      startX: event.clientX,
      rectLeft: rect.left,
      rectWidth: rect.width,
      startValue: Number(value),
      value: Number(value),
      min,
      max,
      inputStep,
      tickStep,
      tickPx,
      onChange,
      moved: false,
    };
  };

  const moveRulerDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = rulerDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    if (!drag.moved && Math.abs(dx) < 3) return;
    drag.moved = true;
    const unitsPerPx = drag.tickStep / drag.tickPx;
    const exactRaw = Math.min(drag.max, Math.max(drag.min, drag.startValue - dx * unitsPerPx));
    setLiveOffsets((current) => ({ ...current, [drag.key]: exactRaw }));
    const snapped = Math.min(drag.max, Math.max(drag.min, roundStep(exactRaw, drag.inputStep)));
    if (snapped !== drag.value) {
      const prev = drag.value;
      drag.value = snapped;
      navigator.vibrate?.(4);
      updateRuler(drag.key, String(snapped), drag.onChange, prev);
    }
    event.preventDefault();
  };

  const endRulerDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = rulerDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    if (!drag.moved) {
      // Tap left or right of the center marker to nudge by one exact step.
      const center = drag.rectLeft + drag.rectWidth / 2;
      const tapOffset = event.clientX - center;
      if (Math.abs(tapOffset) > 12) {
        const delta = tapOffset > 0 ? drag.inputStep : -drag.inputStep;
        const nextVal = Math.min(
          drag.max,
          Math.max(drag.min, roundStep(drag.value + delta, drag.inputStep)),
        );
        if (nextVal !== drag.value) {
          navigator.vibrate?.(4);
          updateRuler(drag.key, String(nextVal), drag.onChange, drag.value);
        }
      }
    }
    setActiveRulerKey(null);
    setLiveOffsets((current) => {
      if (!(drag.key in current)) return current;
      const nextOffsets = { ...current };
      delete nextOffsets[drag.key];
      return nextOffsets;
    });
    rulerDrag.current = null;
  };

  const weightDisplayKg = Math.round(+draft.weight * 10) / 10;
  const weightDisplayLbs = Math.round(+draft.weight * KG_TO_LBS * 10) / 10;
  const goalDisplayKg = Math.round(+draft.goalW * 10) / 10;
  const goalDisplayLbs = Math.round(+draft.goalW * KG_TO_LBS * 10) / 10;
  const heightDisplayIn = Math.round(+draft.height / 2.54);
  const minSafeGoalKg = getMinimumSafeGoalWeightKg(+draft.height);
  const weightNotice =
    step === 5 &&
    +draft.goalW >= minSafeGoalKg &&
    draft.objective === "muscle" &&
    +draft.goalW <= +draft.weight
      ? "Goal weight is at or below current weight — we'll treat this as body recomposition."
      : "";

  const ruler = ({
    label,
    key,
    min,
    max,
    unit,
    value,
    displayValue,
    valueText,
    inputStep = 1,
    tickStep = inputStep,
    tickPx = 18,
    majorEvery = 5,
    midEvery = 0,
    onChange,
    switcher,
    tickLabel = (mark) => mark,
  }: RulerConfig) => {
    const error = fieldErrors[key];
    const errorId = `setup-${key}-error`;
    const numValue = Number(value);
    const activeTrackVal =
      activeRulerKey === key && liveOffsets[key] !== undefined ? liveOffsets[key] : numValue;
    const totalSteps = Math.round((max - min) / tickStep);
    const centerIndex = Math.round((activeTrackVal - min) / tickStep);
    const startIdx = Math.max(0, centerIndex - 32);
    const endIdx = Math.min(totalSteps, centerIndex + 32);
    const visibleTicks: Array<{ idx: number; mark: number; isMajor: boolean; isMid: boolean }> = [];
    for (let idx = startIdx; idx <= endIdx; idx += 1) {
      const mark = roundStep(min + idx * tickStep, tickStep);
      const isMajor = idx % majorEvery === 0;
      const isMid = !isMajor && midEvery > 0 && idx % midEvery === 0;
      visibleTicks.push({ idx, mark, isMajor, isMid });
    }
    const offsetPx = -((activeTrackVal - min) / tickStep) * tickPx;

    return (
      <div className="ruler-field !grid-cols-1">
        <div className="col-span-full flex items-center justify-between gap-3">
          <span className="text-sm font-bold text-[var(--muted)]">{label}</span>
          {switcher}
        </div>
        <div className="col-span-full flex items-center justify-center gap-4">
          <button
            type="button"
            className="ruler-step-btn"
            aria-label={`Decrease ${label}`}
            disabled={numValue <= min}
            onClick={() => {
              clearFieldError(key);
              updateRuler(
                key,
                String(Math.max(min, roundStep(numValue - inputStep, inputStep))),
                onChange,
                numValue,
              );
            }}
          >
            −
          </button>
          <b className="ruler-readout flex items-baseline justify-center gap-2">
            <span
              className={`ruler-value ruler-value-${rulerDirections[key] || "idle"}`}
              key={`${key}-${value}`}
            >
              {displayValue}
            </span>
            <small>{unit}</small>
          </b>
          <button
            type="button"
            className="ruler-step-btn"
            aria-label={`Increase ${label}`}
            disabled={numValue >= max}
            onClick={() => {
              clearFieldError(key);
              updateRuler(
                key,
                String(Math.min(max, roundStep(numValue + inputStep, inputStep))),
                onChange,
                numValue,
              );
            }}
          >
            +
          </button>
        </div>
        <div
          className="ruler-control"
          data-dragging={activeRulerKey === key ? "true" : "false"}
          data-invalid={error ? "true" : "false"}
          style={{ "--ruler-offset": `${offsetPx}px` } as CSSProperties}
          onPointerDown={(event) => {
            clearFieldError(key);
            beginRulerDrag(event, {
              key,
              value: numValue,
              min,
              max,
              inputStep,
              tickStep,
              tickPx,
              onChange,
            });
          }}
          onPointerMove={moveRulerDrag}
          onPointerUp={endRulerDrag}
          onPointerCancel={endRulerDrag}
        >
          <input
            type="range"
            min={min}
            max={max}
            step={inputStep}
            value={numValue}
            aria-label={`${label} picker`}
            aria-valuetext={
              valueText ||
              (key === "height" && unit === "ft / in"
                ? String(displayValue)
                : `${displayValue} ${unit}`)
            }
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={error ? errorId : undefined}
            onClick={(event) => event.preventDefault()}
            onChange={(event) => {
              clearFieldError(key);
              updateRuler(key, event.target.value, onChange, numValue);
            }}
          />
          <div className="ruler-ticks" aria-hidden="true">
            <div className="ruler-tick-track">
              {visibleTicks.map(({ idx, mark, isMajor, isMid }) => (
                <i
                  key={idx}
                  className={isMajor ? "ruler-tick major" : isMid ? "ruler-tick mid" : "ruler-tick"}
                  style={{ left: `${idx * tickPx}px` }}
                >
                  {isMajor && <span className="ruler-tick-num">{tickLabel(mark)}</span>}
                </i>
              ))}
            </div>
            <i className="ruler-marker" />
          </div>
        </div>
        {error && (
          <p id={errorId} className="setup-field-error" role="alert">
            {error}
          </p>
        )}
      </div>
    );
  };

  const genderOptions: Array<[Gender, string, string | null]> = [
    ["male", "Male", "/male_icon_smooth_rounded.svg"],
    ["female", "Female", "/female_icon_smooth_rounded.svg"],
    ["other", "Other / prefer not to say", null],
  ];

  const objectiveOptions: Array<[Objective, string, string]> = [
    ["muscle", "Build muscle", "Strength and size"],
    ["fat-loss", "Burn fat", "Lean and athletic"],
    ["strength", "Get stronger", "Power and performance"],
    ["fitness", "Improve fitness", "Move and feel better"],
  ];

  return (
    <main className="setup-shell">
      <section className={`setup-card setup-step-${step}`}>
        <div className="setup-topbar">
          <span aria-hidden="true" />
          <div className="brand">HTF</div>
          <span className="setup-count">{nameOnly ? "Profile" : `${step}/6`}</span>
        </div>
        {!nameOnly && (
          <div
            className="progress-dots"
            role="progressbar"
            aria-label={`Setup progress, step ${step} of 6`}
            aria-valuemin={1}
            aria-valuemax={6}
            aria-valuenow={step}
          >
            {[1, 2, 3, 4, 5, 6].map((item) => (
              <i key={item} className={item <= step ? "on" : ""} />
            ))}
          </div>
        )}
        <form
          onSubmit={next}
          className={`setup-form slide-${direction}${nameOnly ? " setup-name-only" : ""}`}
          key={step}
        >
          <div className={`setup-heading ${[3, 4, 6].includes(step) ? "pb-2" : ""}`}>
            <span>Personalize your plan</span>
            <h1>{titles[step - 1]}</h1>
          </div>
          {step === 1 && (
            <label className="setup-name-field">
              <span>Your name</span>
              <input
                type="text"
                ref={nameInputRef}
                name="name"
                autoComplete="given-name"
                maxLength={40}
                placeholder="e.g. Raj"
                value={draft.name}
                aria-invalid={Boolean(fieldErrors.name) || undefined}
                aria-describedby={fieldErrors.name ? "setup-name-error" : "setup-name-hint"}
                onFocus={keepNameInputVisible}
                onChange={(event) => {
                  if (fieldErrors.name && event.target.value.trim()) clearFieldError("name");
                  setDraft((item) => ({ ...item, name: event.target.value }));
                }}
              />
              {fieldErrors.name ? (
                <p id="setup-name-error" className="setup-field-error" role="alert">
                  {fieldErrors.name}
                </p>
              ) : (
                <small id="setup-name-hint">We&apos;ll use this name in your Train greeting.</small>
              )}
            </label>
          )}
          {step === 1 && !nameOnly && (
            <section className="gender-selection" aria-labelledby="gender-heading">
              <h2 id="gender-heading">Gender</h2>
              <div className="gender-grid">
                {genderOptions.map(([value, label, image]) => (
                  <button
                    type="button"
                    key={value}
                    aria-pressed={draft.gender === value}
                    className={`${draft.gender === value ? "gender-card on" : "gender-card"}${image ? "" : " gender-card-other"}`}
                    onClick={() => setDraft((item) => ({ ...item, gender: value }))}
                  >
                    {image ? (
                      <span className={`gender-figure ${value}`} aria-hidden="true">
                        <img src={image} alt="" />
                      </span>
                    ) : null}
                    <strong>{label}</strong>
                    <span className="gender-check" aria-hidden="true">
                      ✓
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}
          {step === 2 && (
            <div className="choice-grid">
              {[
                ["3", "3 sessions a week"],
                ["4", "4 sessions a week"],
                ["5", "5 sessions a week"],
                ["6", "6 sessions a week"],
              ].map(([value, label]) => (
                <ChoiceCard
                  key={value}
                  selected={draft.frequency === value}
                  title={label}
                  subtitle={
                    value === "3"
                      ? "Best for beginners"
                      : value === "6"
                        ? "For a more intensive routine"
                        : "A balanced weekly routine"
                  }
                  onClick={() => setDraft((item) => ({ ...item, frequency: value }))}
                />
              ))}
            </div>
          )}
          {step === 3 && (
            <div className="focus-grid">
              {objectiveOptions.map(([value, title, copy]) => (
                <ChoiceCard
                  key={value}
                  tall
                  selected={draft.objective === value}
                  title={title}
                  subtitle={copy}
                  onClick={() =>
                    setDraft((item) => ({
                      ...item,
                      objective: value,
                      goal:
                        value === "fat-loss" ? "lose" : value === "muscle" ? "gain" : "maintain",
                    }))
                  }
                />
              ))}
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
            </div>
          )}
          {step === 4 && (
            <div className="ruler-stack">
              {ruler({
                label: "Age",
                key: "age",
                min: 13,
                max: 90,
                unit: "years",
                value: draft.age,
                displayValue: draft.age,
                valueText: `${draft.age} years`,
                inputStep: 1,
                tickStep: 1,
                tickPx: 28,
                majorEvery: 1,
                onChange: (value) => setDraft((item) => ({ ...item, age: value })),
              })}
              {heightUnit === "cm"
                ? ruler({
                    label: "Height",
                    key: "height",
                    min: 120,
                    max: 220,
                    unit: "cm",
                    value: Math.round(+draft.height),
                    displayValue: `${Math.round(+draft.height)}`,
                    valueText: `${Math.round(+draft.height)} centimeters`,
                    inputStep: 1,
                    tickStep: 1,
                    tickPx: 16,
                    majorEvery: 5,
                    onChange: (value) => setDraft((item) => ({ ...item, height: value })),
                    switcher: unitToggle(heightUnit, setHeightUnit, ["cm", "ft / in"], "height"),
                  })
                : ruler({
                    label: "Height",
                    key: "height",
                    min: 48,
                    max: 86,
                    unit: "ft / in",
                    value: heightDisplayIn,
                    displayValue: `${Math.floor(heightDisplayIn / 12)} ft ${heightDisplayIn % 12} in`,
                    valueText: `${Math.floor(heightDisplayIn / 12)} feet ${heightDisplayIn % 12} inches`,
                    inputStep: 1,
                    tickStep: 1,
                    tickPx: 26,
                    majorEvery: 3,
                    onChange: (inches) =>
                      setDraft((item) => ({
                        ...item,
                        height: String(Math.round(Number(inches) * 2.54)),
                      })),
                    switcher: unitToggle(heightUnit, setHeightUnit, ["cm", "ft / in"], "height"),
                    tickLabel: (inches) => `${Math.floor(inches / 12)}'${inches % 12}"`,
                  })}
            </div>
          )}
          {step === 5 && (
            <div className="ruler-stack">
              {weightUnit === "kg"
                ? ruler({
                    label: "Current weight",
                    key: "weight",
                    min: 25,
                    max: 250,
                    unit: "kg",
                    value: weightDisplayKg,
                    displayValue: weightDisplayKg.toFixed(1),
                    valueText: `${weightDisplayKg.toFixed(1)} kilograms`,
                    inputStep: 0.1,
                    tickStep: 0.1,
                    tickPx: 12,
                    majorEvery: 10,
                    midEvery: 5,
                    onChange: (value) => setDraft((item) => ({ ...item, weight: value })),
                    switcher: unitToggle(weightUnit, setWeightUnit, ["kg", "lbs"], "weight"),
                  })
                : ruler({
                    label: "Current weight",
                    key: "weight",
                    min: 55,
                    max: 550,
                    unit: "lbs",
                    value: weightDisplayLbs,
                    displayValue: weightDisplayLbs.toFixed(1),
                    valueText: `${weightDisplayLbs.toFixed(1)} pounds`,
                    inputStep: 0.1,
                    tickStep: 0.1,
                    tickPx: 12,
                    majorEvery: 10,
                    midEvery: 5,
                    onChange: (lbs) =>
                      setDraft((item) => ({
                        ...item,
                        weight: String(Math.round((Number(lbs) / KG_TO_LBS) * 100) / 100),
                      })),
                    switcher: unitToggle(weightUnit, setWeightUnit, ["kg", "lbs"], "weight"),
                  })}
              {weightUnit === "kg"
                ? ruler({
                    label: "Goal weight",
                    key: "goalW",
                    min: 25,
                    max: 250,
                    unit: "kg",
                    value: goalDisplayKg,
                    displayValue: goalDisplayKg.toFixed(1),
                    valueText: `${goalDisplayKg.toFixed(1)} kilograms`,
                    inputStep: 0.1,
                    tickStep: 0.1,
                    tickPx: 12,
                    majorEvery: 10,
                    midEvery: 5,
                    onChange: (value) => setDraft((item) => ({ ...item, goalW: value })),
                  })
                : ruler({
                    label: "Goal weight",
                    key: "goalW",
                    min: 55,
                    max: 550,
                    unit: "lbs",
                    value: goalDisplayLbs,
                    displayValue: goalDisplayLbs.toFixed(1),
                    valueText: `${goalDisplayLbs.toFixed(1)} pounds`,
                    inputStep: 0.1,
                    tickStep: 0.1,
                    tickPx: 12,
                    majorEvery: 10,
                    midEvery: 5,
                    onChange: (lbs) =>
                      setDraft((item) => ({
                        ...item,
                        goalW: String(Math.round((Number(lbs) / KG_TO_LBS) * 100) / 100),
                      })),
                  })}
            </div>
          )}
          {step === 6 && (
            <div className="choice-grid">
              {LEVELS.map((level, index) => (
                <ChoiceCard
                  key={level}
                  selected={draft.plan === index}
                  title={LEVEL_NAMES[level]}
                  subtitle={
                    [
                      "Table and chair versions",
                      "Floor work",
                      "Advanced variations",
                      "Hardest variations",
                    ][index]
                  }
                  onClick={() => setDraft((item) => ({ ...item, plan: index }))}
                />
              ))}
            </div>
          )}
          <div className="row !flex-col !items-stretch !justify-end !gap-3 setup-actions">
            {weightNotice && (
              <p className="setup-inline-warning" role="status">
                {weightNotice}
              </p>
            )}
            <button className="primary setup-next" type="submit">
              {nameOnly ? "Save name" : step === 6 ? "Create my plan" : "Continue"}
              <span aria-hidden="true">→</span>
            </button>
            {step > 1 || state.profile ? (
              <button
                type="button"
                className="!min-h-11 !self-center !bg-transparent !text-[var(--muted)] text-sm font-bold transition-colors duration-200 hover:!text-[var(--text)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:outline-offset-2"
                onClick={goBack}
              >
                Go back
              </button>
            ) : null}
          </div>
        </form>
      </section>
    </main>
  );
}
