export interface ExerciseMediaEntry {
  modelUrl: string | null;
  imageUrl: string | null;
  groundContact: boolean;
  cueSummary: string;
}

/**
 * Per-exercise 2D/3D visual guide registry.
 *
 * Adding future exercise media without rewriting player logic:
 * 1. Drop a 3D `.glb` animation into `public/models/<id>.glb` and set `modelUrl`.
 * 2. Drop a 2D image/animated WebP/GIF/SVG into `public/guides/<id>.webp` and set `imageUrl`.
 *
 * Playback rules:
 * - When `modelUrl` is present, ExercisePlayer loads 3D asynchronously and renders the 2D guide immediately while streaming.
 * - When `modelUrl` is null, ExercisePlayer renders `imageUrl` (if provided) or the built-in animated 2D vector figure + `cueSummary`.
 */
export const EXERCISE_MEDIA: Record<string, ExerciseMediaEntry> = {
  "push-ups": {
    modelUrl: "/models/motions/v2/push-ups.glb",
    imageUrl: null,
    groundContact: true,
    cueSummary: "Brace core, lower chest smoothly toward the surface, elbows ~45 deg.",
  },
  "table-rows": {
    modelUrl: "/models/motions/v2/table-rows.glb",
    imageUrl: null,
    groundContact: true,
    cueSummary: "Keep a straight body line, pull chest to the edge, squeeze shoulder blades.",
  },
  "chair-dips": {
    modelUrl: "/models/motions/v2/chair-dips.glb",
    imageUrl: null,
    groundContact: true,
    cueSummary: "Keep hips close to the seat, shoulders down, press smoothly through palms.",
  },
  "split-squats": {
    modelUrl: "/models/motions/v2/split-squats.glb",
    imageUrl: null,
    groundContact: true,
    cueSummary: "Drop back knee with a tall torso and drive through your front heel.",
  },
  plank: {
    modelUrl: "/models/motions/v2/plank.glb",
    imageUrl: null,
    groundContact: true,
    cueSummary: "Squeeze glutes, keep ribs tucked, and hold a level line from shoulders to heels.",
  },
  "pull-ups": {
    modelUrl: "/models/motions/v2/pull-ups.glb",
    imageUrl: null,
    groundContact: true,
    cueSummary: "Depress shoulders first, pull elbows down toward ribs, avoid swinging.",
  },
  "bench-press": {
    modelUrl: "/models/motions/v2/bench-press.glb",
    imageUrl: null,
    groundContact: true,
    cueSummary: "Set shoulder blades flat, lower under control, and press evenly.",
  },
  "bicep-curls": {
    modelUrl: "/models/motions/v2/bicep-curls.glb",
    imageUrl: null,
    groundContact: true,
    cueSummary: "Pin elbows at your sides and control the lowering phase without leaning back.",
  },
  "tricep-extensions": {
    modelUrl: "/models/motions/v2/tricep-extensions.glb",
    imageUrl: null,
    groundContact: true,
    cueSummary: "Keep upper arms steady and ribs braced while extending to full lockout.",
  },
  "shoulder-press": {
    modelUrl: "/models/motions/v2/shoulder-press.glb",
    imageUrl: null,
    groundContact: true,
    cueSummary: "Keep forearms vertical and ribs stacked over hips as you press overhead.",
  },
  "lateral-raises": {
    modelUrl: "/models/motions/v2/lateral-raises.glb",
    imageUrl: null,
    groundContact: true,
    cueSummary: "Keep a soft elbow bend, lead with the elbows, and pause at shoulder height.",
  },
  squats: {
    modelUrl: "/models/motions/v2/squats.glb",
    imageUrl: null,
    groundContact: true,
    cueSummary: "Sit between your hips with whole feet planted and knees tracking over toes.",
  },
  lunges: {
    modelUrl: "/models/motions/v2/lunges.glb",
    imageUrl: null,
    groundContact: true,
    cueSummary: "Lower straight down under control and push strongly through the front foot.",
  },
  deadlifts: {
    modelUrl: "/models/motions/v2/deadlifts.glb",
    imageUrl: null,
    groundContact: true,
    cueSummary: "Push hips back with a neutral spine and drive the floor away to stand tall.",
  },
  "calf-raises": {
    modelUrl: "/models/motions/v2/calf-raises.glb",
    imageUrl: null,
    groundContact: true,
    cueSummary: "Rise high onto the balls of your feet, pause briefly, and lower slowly.",
  },
  "leg-extensions": {
    modelUrl: "/models/motions/v2/leg-extensions.glb",
    imageUrl: null,
    groundContact: true,
    cueSummary: "Extend smoothly without snapping the knee and lower slowly under tension.",
  },
  crunches: {
    modelUrl: "/models/motions/v2/crunches.glb",
    imageUrl: null,
    groundContact: true,
    cueSummary: "Exhale while curling ribs toward hips without pulling on your neck.",
  },
  "leg-raises": {
    modelUrl: "/models/motions/v2/leg-raises.glb",
    imageUrl: null,
    groundContact: true,
    cueSummary: "Press your lower back gently down and lower legs slowly to keep core tension.",
  },
  "russian-twists": {
    modelUrl: "/models/motions/v2/russian-twists.glb",
    imageUrl: null,
    groundContact: true,
    cueSummary: "Lift your chest tall and rotate smoothly through your upper torso.",
  },
};

export function usesAnatomyAtlas(url?: string | null) {
  return (
    Boolean(url?.startsWith("/models/motions/")) ||
    url === "/models/push-up.anatomy.glb" ||
    url === "/models/plank.glb" ||
    url === "/models/lunges.glb"
  );
}

/** Original v1 motion clip URLs preserved intact on disk as fallback references. */
export const EXERCISE_MEDIA_V1_FALLBACK: Record<string, string> = Object.fromEntries(
  Object.keys(EXERCISE_MEDIA).map((id) => [id, `/models/motions/${id}.glb`]),
);

export function getExerciseMedia(exerciseId: string): ExerciseMediaEntry {
  return (
    EXERCISE_MEDIA[exerciseId] || {
      modelUrl: null,
      imageUrl: null,
      groundContact: false,
      cueSummary: "",
    }
  );
}

// Demonstrations describe the recorded movement independently of progression.
export const demoLabels: Record<string, string> = {
  "push-ups": "Floor push-up",
  "chair-dips": "Bent-knee dip",
  "table-rows": "Inverted row",
  "split-squats": "Left foot forward",
  plank: "Forearm hold",
  "pull-ups": "Overhand grip",
  "bench-press": "Dumbbell press",
  "bicep-curls": "Two-arm curl",
  "tricep-extensions": "Overhead extension",
  "shoulder-press": "Seated press",
  "lateral-raises": "Lateral raise",
  squats: "Air squat",
  lunges: "Forward lunge",
  deadlifts: "Barbell hinge",
  "calf-raises": "Two-leg raise",
  "leg-extensions": "Seated extension",
  crunches: "Short curl",
  "leg-raises": "Two-leg raise",
  "russian-twists": "Seated twist",
};
