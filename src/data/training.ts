import type { Exercise, ExerciseProgressionStep, ExerciseVariantInfo } from "../types";

export const EXERCISES: Exercise[] = [
  {
    id: "push-ups",
    name: "Push-ups",
    category: "Upper body",
    variation: "Hands on table edge",
    target: "8–10",
    description: "Lower and raise the body with a straight line from shoulders to feet.",
    technique: ["Brace the core.", "Keep elbows at a controlled angle.", "Move the chest down evenly.", "Press the floor away."],
    muscles: ["Chest", "Triceps", "Front shoulders", "Core"],
    primary: [
      { name: "Pectoralis Major", activation: 95, category: "primary" },
      { name: "Triceps Brachii", activation: 85, category: "primary" },
      { name: "Anterior Deltoid", activation: 75, category: "primary" },
    ],
    secondary: [
      { name: "Serratus Anterior", activation: 58, category: "secondary" },
      { name: "Pectoralis Minor", activation: 48, category: "secondary" },
    ],
    stabilizers: [
      { name: "Core", activation: 45, category: "stabilizing" },
      { name: "Gluteus Maximus", activation: 38, category: "stabilizing" },
    ],
  },
  { id: "table-rows", name: "Table rows", category: "Upper body", variation: "Legs straight", target: "8", muscles: ["Back", "Biceps", "Grip"], description: "Pull the chest toward a stable table while keeping a straight body line.", technique: ["Set the shoulders down.", "Keep a straight line.", "Pull with the elbows."], primary: [], secondary: [], stabilizers: [] },
  { id: "chair-dips", name: "Chair dips", category: "Upper body", variation: "Feet close to chair", target: "6", muscles: ["Triceps", "Shoulders", "Chest"], description: "Lower and press using the arms and supported chair.", technique: ["Keep hips close to the chair.", "Do not shrug.", "Press through the palms."], primary: [], secondary: [], stabilizers: [] },
  { id: "split-squats", name: "Split squats", category: "Lower body", variation: "No chair", target: "8", muscles: ["Quads", "Glutes", "Hamstrings"], description: "Lower the rear knee while maintaining balance in a split stance.", technique: ["Keep the front foot planted.", "Use a tall torso.", "Drive through the front heel."], primary: [], secondary: [], stabilizers: [] },
  { id: "plank", name: "Plank", category: "Core", variation: "Hold", target: "20 sec", muscles: ["Core", "Shoulders"], description: "Hold a rigid body line using the forearms and feet.", technique: ["Squeeze the glutes.", "Keep ribs down.", "Avoid lifting the hips."], primary: [], secondary: [], stabilizers: [] },
  { id: "pull-ups", name: "Pull-ups", category: "Upper body", variation: "Overhand grip", target: "6–8", muscles: ["Back", "Biceps", "Forearms"], description: "Pull the chest toward a stable bar while keeping the torso controlled.", technique: ["Start with relaxed shoulders.", "Drive elbows downward.", "Avoid swinging."], primary: [{ name: "Latissimus Dorsi", activation: 92, category: "primary" }, { name: "Biceps Brachii", activation: 82, category: "primary" }], secondary: [{ name: "Rear Deltoid", activation: 55, category: "secondary" }], stabilizers: [{ name: "Core", activation: 42, category: "stabilizing" }] },
  { id: "bench-press", name: "Bench Press", category: "Upper body", variation: "Neutral grip", target: "8–10", muscles: ["Chest", "Triceps", "Shoulders"], description: "Lower and press a stable load with shoulder-width hands.", technique: ["Keep shoulder blades down.", "Control the descent.", "Press evenly."], primary: [{ name: "Pectoralis Major", activation: 94, category: "primary" }, { name: "Triceps Brachii", activation: 78, category: "primary" }], secondary: [{ name: "Anterior Deltoid", activation: 68, category: "secondary" }], stabilizers: [{ name: "Rotator Cuff", activation: 38, category: "stabilizing" }] },
  { id: "bicep-curls", name: "Bicep Curls", category: "Upper body", variation: "Supinated grip", target: "10–12", muscles: ["Biceps", "Forearms"], description: "Curl the forearms toward the shoulders without swinging.", technique: ["Keep elbows close.", "Control the lowering.", "Avoid leaning back."], primary: [{ name: "Biceps Brachii", activation: 96, category: "primary" }, { name: "Brachialis", activation: 74, category: "primary" }], secondary: [{ name: "Forearm Flexors", activation: 52, category: "secondary" }], stabilizers: [{ name: "Core", activation: 32, category: "stabilizing" }] },
  { id: "tricep-extensions", name: "Tricep Extensions", category: "Upper body", variation: "Overhead", target: "10–12", muscles: ["Triceps", "Shoulders"], description: "Extend the elbows while keeping the upper arms still.", technique: ["Brace the ribs.", "Keep elbows forward.", "Fully extend without shrugging."], primary: [{ name: "Triceps Brachii", activation: 95, category: "primary" }], secondary: [{ name: "Anconeus", activation: 50, category: "secondary" }], stabilizers: [{ name: "Core", activation: 35, category: "stabilizing" }] },
  { id: "shoulder-press", name: "Shoulder Press", category: "Upper body", variation: "Seated or standing", target: "8–10", muscles: ["Shoulders", "Triceps", "Core"], description: "Press the arms overhead with ribs stacked over hips.", technique: ["Brace the trunk.", "Keep forearms vertical.", "Avoid leaning backward."], primary: [{ name: "Anterior Deltoid", activation: 94, category: "primary" }, { name: "Triceps Brachii", activation: 68, category: "primary" }], secondary: [{ name: "Lateral Deltoid", activation: 72, category: "secondary" }], stabilizers: [{ name: "Core", activation: 48, category: "stabilizing" }] },
  { id: "lateral-raises", name: "Lateral Raises", category: "Upper body", variation: "Soft elbow bend", target: "10–12", muscles: ["Side shoulders", "Upper traps"], description: "Raise the arms out to shoulder height with controlled motion.", technique: ["Use a slight elbow bend.", "Lead with the elbows.", "Stop at shoulder height."], primary: [{ name: "Lateral Deltoid", activation: 92, category: "primary" }], secondary: [{ name: "Anterior Deltoid", activation: 48, category: "secondary" }, { name: "Upper Trapezius", activation: 44, category: "secondary" }], stabilizers: [{ name: "Core", activation: 28, category: "stabilizing" }] },
  { id: "squats", name: "Squats", category: "Lower body", variation: "Bodyweight", target: "10–12", muscles: ["Quads", "Glutes", "Hamstrings"], description: "Sit between the hips and stand while keeping the whole foot grounded.", technique: ["Use a comfortable stance.", "Keep knees tracking with toes.", "Stand through the whole foot."], primary: [{ name: "Quadriceps", activation: 94, category: "primary" }, { name: "Gluteus Maximus", activation: 82, category: "primary" }], secondary: [{ name: "Hamstrings", activation: 58, category: "secondary" }], stabilizers: [{ name: "Core", activation: 44, category: "stabilizing" }] },
  { id: "lunges", name: "Lunges", category: "Lower body", variation: "Forward or static", target: "8 each", muscles: ["Quads", "Glutes", "Hamstrings"], description: "Lower straight down in a split stance and return to standing.", technique: ["Keep the torso tall.", "Control the back knee.", "Drive through the front foot."], primary: [{ name: "Quadriceps", activation: 88, category: "primary" }, { name: "Gluteus Maximus", activation: 86, category: "primary" }], secondary: [{ name: "Hamstrings", activation: 54, category: "secondary" }], stabilizers: [{ name: "Hip Abductors", activation: 48, category: "stabilizing" }] },
  { id: "deadlifts", name: "Deadlifts", category: "Lower body", variation: "Hip hinge", target: "6–8", muscles: ["Hamstrings", "Glutes", "Back"], description: "Hinge the hips and stand while keeping the spine neutral.", technique: ["Set the lats down.", "Push the floor away.", "Stand tall without leaning back."], primary: [{ name: "Gluteus Maximus", activation: 92, category: "primary" }, { name: "Hamstrings", activation: 88, category: "primary" }], secondary: [{ name: "Erector Spinae", activation: 72, category: "secondary" }], stabilizers: [{ name: "Core", activation: 62, category: "stabilizing" }] },
  { id: "calf-raises", name: "Calf Raises", category: "Lower body", variation: "Straight knees", target: "12–15", muscles: ["Calves"], description: "Raise onto the toes and lower slowly under control.", technique: ["Keep knees long.", "Pause at the top.", "Avoid rolling the ankles."], primary: [{ name: "Gastrocnemius", activation: 94, category: "primary" }, { name: "Soleus", activation: 78, category: "primary" }], secondary: [], stabilizers: [{ name: "Core", activation: 24, category: "stabilizing" }] },
  { id: "leg-extensions", name: "Leg Extensions", category: "Lower body", variation: "Controlled range", target: "10–12", muscles: ["Quadriceps"], description: "Extend the knees smoothly and lower under control.", technique: ["Keep the trunk tall.", "Pause near extension.", "Do not lock the joint aggressively."], primary: [{ name: "Quadriceps", activation: 96, category: "primary" }], secondary: [], stabilizers: [{ name: "Core", activation: 24, category: "stabilizing" }] },
  { id: "crunches", name: "Crunches", category: "Core", variation: "Short range", target: "10–15", muscles: ["Upper abs", "Hip flexors"], description: "Lift the upper trunk while keeping the lower back relaxed.", technique: ["Exhale while curling.", "Keep the chin open.", "Avoid pulling the neck."], primary: [{ name: "Rectus Abdominis", activation: 92, category: "primary" }], secondary: [{ name: "Obliques", activation: 48, category: "secondary" }], stabilizers: [{ name: "Hip Flexors", activation: 38, category: "stabilizing" }] },
  { id: "leg-raises", name: "Leg Raises", category: "Core", variation: "Bent or straight", target: "8–12", muscles: ["Lower abs", "Hip flexors"], description: "Lower the legs slowly without allowing the back to arch.", technique: ["Press the lower back down.", "Move slowly.", "Bend knees if needed."], primary: [{ name: "Rectus Abdominis", activation: 88, category: "primary" }], secondary: [{ name: "Hip Flexors", activation: 62, category: "secondary" }], stabilizers: [{ name: "Obliques", activation: 44, category: "stabilizing" }] },
  { id: "russian-twists", name: "Russian Twists", category: "Core", variation: "Controlled rotation", target: "10 each", muscles: ["Obliques", "Core"], description: "Rotate the trunk from side to side while keeping the spine neutral.", technique: ["Lift the chest.", "Move through the ribs.", "Control the rotation."], primary: [{ name: "Obliques", activation: 94, category: "primary" }], secondary: [{ name: "Rectus Abdominis", activation: 54, category: "secondary" }], stabilizers: [{ name: "Hip Flexors", activation: 36, category: "stabilizing" }] },
];

export const WARMUPS: string[] = [
  "Arm circles: 10 forward, 10 back",
  "Wall push-ups: 10",
  "Bodyweight squats: 10",
  "Plank: 20 seconds",
];

export const EXERCISE_PROGRESSIONS: Record<string, ExerciseProgressionStep[]> = {
  "push-ups": [
    { variation: "Wall push-ups", target: "10–12" },
    { variation: "Hands on table edge", target: "8–10" },
    { variation: "Floor push-ups", target: "8–12" },
    { variation: "Diamond push-ups", target: "6–10" },
  ],
  "table-rows": [
    { variation: "Knees bent, high angle", target: "8–10" },
    { variation: "Legs straight", target: "8" },
    { variation: "Feet elevated", target: "8–12" },
  ],
  "chair-dips": [
    { variation: "Knees bent", target: "6–8" },
    { variation: "Feet close to chair", target: "6" },
    { variation: "Legs straight", target: "8–10" },
  ],
  "split-squats": [
    { variation: "Supported hand hold", target: "8" },
    { variation: "No chair", target: "8" },
    { variation: "Rear foot elevated", target: "8–12" },
  ],
  plank: [
    { variation: "Knees down", target: "20 sec" },
    { variation: "Hold", target: "20 sec" },
    { variation: "Long-lever hold", target: "30 sec" },
  ],
  "pull-ups": [
    { variation: "Band-assisted or negative", target: "5–6" },
    { variation: "Overhand grip", target: "6–8" },
    { variation: "Chest-to-bar", target: "6–10" },
  ],
  "bench-press": [
    { variation: "Light controlled tempo", target: "10–12" },
    { variation: "Neutral grip", target: "8–10" },
    { variation: "Paused press", target: "8–12" },
  ],
  "bicep-curls": [
    { variation: "Alternating light", target: "12" },
    { variation: "Supinated grip", target: "10–12" },
    { variation: "Slow eccentric 3s", target: "10–14" },
  ],
  "tricep-extensions": [
    { variation: "Two-arm light", target: "10–12" },
    { variation: "Overhead", target: "10–12" },
    { variation: "Single-arm overhead", target: "10–14" },
  ],
  "shoulder-press": [
    { variation: "Seated supported", target: "8–10" },
    { variation: "Seated or standing", target: "8–10" },
    { variation: "Pike push-up press", target: "8–12" },
  ],
  "lateral-raises": [
    { variation: "Bent-arm short lever", target: "12" },
    { variation: "Soft elbow bend", target: "10–12" },
    { variation: "Top-pause raises", target: "12–15" },
  ],
  squats: [
    { variation: "Box-assisted", target: "10–12" },
    { variation: "Bodyweight", target: "10–12" },
    { variation: "Tempo paused squats", target: "12–15" },
  ],
  lunges: [
    { variation: "Hand-supported static", target: "8 each" },
    { variation: "Forward or static", target: "8 each" },
    { variation: "Walking lunges", target: "10 each" },
  ],
  deadlifts: [
    { variation: "Short-range hip hinge", target: "8" },
    { variation: "Hip hinge", target: "6–8" },
    { variation: "Single-leg RDL", target: "8 each" },
  ],
  "calf-raises": [
    { variation: "Two-leg supported", target: "12–15" },
    { variation: "Straight knees", target: "12–15" },
    { variation: "Single-leg deficit", target: "12 each" },
  ],
  "leg-extensions": [
    { variation: "Seated bodyweight", target: "10–12" },
    { variation: "Controlled range", target: "10–12" },
    { variation: "Reverse Nordic lean", target: "8–10" },
  ],
  crunches: [
    { variation: "Partial curl", target: "10–12" },
    { variation: "Short range", target: "10–15" },
    { variation: "Hollow crunch", target: "12–18" },
  ],
  "leg-raises": [
    { variation: "Bent knees", target: "8–10" },
    { variation: "Bent or straight", target: "8–12" },
    { variation: "Straight slow lower", target: "10–14" },
  ],
  "russian-twists": [
    { variation: "Heels down", target: "10 each" },
    { variation: "Controlled rotation", target: "10 each" },
    { variation: "Feet elevated", target: "12 each" },
  ],
};

export function getExerciseVariant(exercise: Exercise | null | undefined, levelIndex?: number): ExerciseVariantInfo {
  if (!exercise) return { variation: "", target: "", level: 1, maxLevel: 2, hasEasier: false, hasHarder: false };
  const ladder = EXERCISE_PROGRESSIONS[exercise.id] || [{ variation: exercise.variation, target: exercise.target }];
  const defaultIdx = ladder.length > 1 ? 1 : 0;
  const maxIdx = ladder.length - 1;
  const safeLevel = typeof levelIndex === "number" && Number.isInteger(levelIndex)
    ? Math.min(maxIdx, Math.max(0, levelIndex))
    : defaultIdx;
  const step = ladder[safeLevel] || { variation: exercise.variation, target: exercise.target };
  return {
    variation: step.variation,
    target: step.target,
    level: safeLevel,
    maxLevel: maxIdx,
    hasEasier: safeLevel > 0,
    hasHarder: safeLevel < maxIdx,
    nextHarder: safeLevel < maxIdx ? ladder[safeLevel + 1] : null,
    nextEasier: safeLevel > 0 ? ladder[safeLevel - 1] : null,
  };
}
