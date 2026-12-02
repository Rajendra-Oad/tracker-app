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
    modelUrl: "/models/push-up.glb",
    imageUrl: null,
    groundContact: true,
    cueSummary: "Brace core, lower chest smoothly toward the surface, elbows ~45 deg.",
  },
  "table-rows": {
    modelUrl: null,
    imageUrl: null,
    groundContact: false,
    cueSummary: "Keep a straight body line, pull chest to the edge, squeeze shoulder blades.",
  },
  "chair-dips": {
    modelUrl: null,
    imageUrl: null,
    groundContact: false,
    cueSummary: "Keep hips close to the seat, shoulders down, press smoothly through palms.",
  },
  "split-squats": {
    modelUrl: null,
    imageUrl: null,
    groundContact: false,
    cueSummary: "Drop back knee with a tall torso and drive through your front heel.",
  },
  plank: {
    modelUrl: null,
    imageUrl: null,
    groundContact: false,
    cueSummary: "Squeeze glutes, keep ribs tucked, and hold a level line from shoulders to heels.",
  },
  "pull-ups": {
    modelUrl: null,
    imageUrl: null,
    groundContact: false,
    cueSummary: "Depress shoulders first, pull elbows down toward ribs, avoid swinging.",
  },
  "bench-press": {
    modelUrl: null,
    imageUrl: null,
    groundContact: false,
    cueSummary: "Set shoulder blades flat, lower under control, and press evenly.",
  },
  "bicep-curls": {
    modelUrl: null,
    imageUrl: null,
    groundContact: false,
    cueSummary: "Pin elbows at your sides and control the lowering phase without leaning back.",
  },
  "tricep-extensions": {
    modelUrl: null,
    imageUrl: null,
    groundContact: false,
    cueSummary: "Keep upper arms steady and ribs braced while extending to full lockout.",
  },
  "shoulder-press": {
    modelUrl: null,
    imageUrl: null,
    groundContact: false,
    cueSummary: "Keep forearms vertical and ribs stacked over hips as you press overhead.",
  },
  "lateral-raises": {
    modelUrl: null,
    imageUrl: null,
    groundContact: false,
    cueSummary: "Keep a soft elbow bend, lead with the elbows, and pause at shoulder height.",
  },
  squats: {
    modelUrl: "/models/squats.glb?v=2",
    imageUrl: null,
    groundContact: true,
    cueSummary: "Sit between your hips with whole feet planted and knees tracking over toes.",
  },
  lunges: {
    modelUrl: null,
    imageUrl: null,
    groundContact: false,
    cueSummary: "Lower straight down under control and push strongly through the front foot.",
  },
  deadlifts: {
    modelUrl: null,
    imageUrl: null,
    groundContact: false,
    cueSummary: "Push hips back with a neutral spine and drive the floor away to stand tall.",
  },
  "calf-raises": {
    modelUrl: null,
    imageUrl: null,
    groundContact: false,
    cueSummary: "Rise high onto the balls of your feet, pause briefly, and lower slowly.",
  },
  "leg-extensions": {
    modelUrl: null,
    imageUrl: null,
    groundContact: false,
    cueSummary: "Extend smoothly without snapping the knee and lower slowly under tension.",
  },
  crunches: {
    modelUrl: null,
    imageUrl: null,
    groundContact: false,
    cueSummary: "Exhale while curling ribs toward hips without pulling on your neck.",
  },
  "leg-raises": {
    modelUrl: null,
    imageUrl: null,
    groundContact: false,
    cueSummary: "Press your lower back gently down and lower legs slowly to keep core tension.",
  },
  "russian-twists": {
    modelUrl: null,
    imageUrl: null,
    groundContact: false,
    cueSummary: "Lift your chest tall and rotate smoothly through your upper torso.",
  },
};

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
