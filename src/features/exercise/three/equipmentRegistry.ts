export type HandSide = "Left" | "Right";

export interface HandGripSpec {
  url: string;
  sides: readonly HandSide[];
  /** Local offset inside `mixamorig<Side>Hand` (armature native unit: centimetres). */
  gripOffsetCm: readonly [number, number, number];
  /** Local Euler rotation (radians, XYZ) aligning the GLB grip axis (+X) with the fist channel. */
  rotationEuler?: readonly [number, number, number];
  /** Scale multiplier on top of the 100 cm/m unit conversion. */
  scale?: number;
}

export interface StationaryEquipmentSpec {
  url: string;
  /** World-space position offset relative to the grounded clip frame (x, y from floor, z in body-local m before bodyScale). */
  offset: readonly [number, number, number];
  /** Uniform scale multiplier (1 = true real-world meters). */
  scale?: number;
  /** Optional Y rotation in radians. */
  rotationY?: number;
  /** Whether to align offset.z with clip `bodyScale` (matches legacy clipLayout coordinates). */
  scaleZWithBody?: boolean;
  /** Optional backrest hinge angle in degrees (`0` flat to `85` upright). */
  backrestAngleDeg?: number;
  /** Optional seat hinge angle in degrees (`0` flat to `20` tilted). */
  seatAngleDeg?: number;
}

export interface BarbellPlateSlot {
  url: string;
  thicknessM: number;
}

export interface BarbellSyncSpec {
  url: string;
  /** Local offset inside `mixamorig<Side>Hand` (centimetres) for left and right grip anchors. */
  leftGripOffsetCm: readonly [number, number, number];
  rightGripOffsetCm: readonly [number, number, number];
  /** Distance from bar center to the inner sleeve shoulder (matches `barbell.glb` `sleeveStartX`). */
  sleeveStartX: number;
  /** Removable Olympic plates loaded symmetrically outward from the inner flange on each sleeve. */
  plates?: readonly BarbellPlateSlot[];
  /** Uniform scale multiplier (default 1 = real-world meters). */
  scale?: number;
}

export interface ExerciseEquipmentConfig {
  stationary?: readonly StationaryEquipmentSpec[];
  dumbbells?: HandGripSpec;
  barbell?: BarbellSyncSpec;
  /** Optional legacy fallback support rendered by `equipment.ts` where no Blood bench/bar applies. */
  legacySupport?: "chair-dips" | "seat" | "table-rows" | "pull-ups";
}

export const EQUIPMENT_URLS = {
  flatBench: "/models/equipment/flat-bench.glb",
  adjustableBench: "/models/equipment/adjustable-bench.glb",
  hexDumbbell5kg: "/models/equipment/hex-dumbbell-5kg.glb",
  hexDumbbell: "/models/equipment/hex-dumbbell.glb",
  hexDumbbell20kg: "/models/equipment/hex-dumbbell-20kg.glb",
  barbell: "/models/equipment/barbell.glb",
  kettlebell: "/models/equipment/kettlebell.glb",
  weightPlate5kg: "/models/equipment/weight-plate-5kg.glb",
  weightPlate10kg: "/models/equipment/weight-plate-10kg.glb",
  weightPlate20kg: "/models/equipment/weight-plate-20kg.glb",
} as const;

export const EQUIPMENT_PLATES = {
  kg5: { url: EQUIPMENT_URLS.weightPlate5kg, thicknessM: 0.026 },
  kg10: { url: EQUIPMENT_URLS.weightPlate10kg, thicknessM: 0.036 },
  kg20: { url: EQUIPMENT_URLS.weightPlate20kg, thicknessM: 0.048 },
} as const satisfies Record<string, BarbellPlateSlot>;

/**
 * Hand bone grip anchor measured from `body.glb` Mixamo curled-fist finger joints:
 * wrist is (0, 0, 0) cm, Middle1..3 curl around y ~ 12.2 cm, z ~ +1.4 cm symmetrically
 * on both LeftHand and RightHand (fixing the legacy asymmetric z = -3 / +3 sign bug).
 */
export const DEFAULT_FIST_GRIP_CM: readonly [number, number, number] = [0, 12.2, 1.4];

export const EXERCISE_EQUIPMENT: Record<string, ExerciseEquipmentConfig> = {
  "bench-press": {
    stationary: [
      {
        url: EQUIPMENT_URLS.flatBench,
        offset: [0, 0, -0.295],
        scale: 1,
        scaleZWithBody: true,
      },
    ],
    dumbbells: {
      url: EQUIPMENT_URLS.hexDumbbell,
      sides: ["Left", "Right"],
      gripOffsetCm: DEFAULT_FIST_GRIP_CM,
      scale: 1,
    },
  },
  "bicep-curls": {
    dumbbells: {
      url: EQUIPMENT_URLS.hexDumbbell,
      sides: ["Left", "Right"],
      gripOffsetCm: DEFAULT_FIST_GRIP_CM,
      scale: 1,
    },
  },
  "tricep-extensions": {
    dumbbells: {
      url: EQUIPMENT_URLS.hexDumbbell5kg,
      sides: ["Left", "Right"],
      gripOffsetCm: DEFAULT_FIST_GRIP_CM,
      scale: 1,
    },
  },
  "shoulder-press": {
    stationary: [
      {
        url: EQUIPMENT_URLS.adjustableBench,
        offset: [0, 0, -0.105],
        scale: 1,
        scaleZWithBody: true,
        backrestAngleDeg: 80,
        seatAngleDeg: 10,
      },
    ],
    dumbbells: {
      url: EQUIPMENT_URLS.hexDumbbell,
      sides: ["Left", "Right"],
      gripOffsetCm: DEFAULT_FIST_GRIP_CM,
      scale: 1,
    },
  },
  "lateral-raises": {
    dumbbells: {
      url: EQUIPMENT_URLS.hexDumbbell5kg,
      sides: ["Left", "Right"],
      gripOffsetCm: DEFAULT_FIST_GRIP_CM,
      scale: 1,
    },
  },
  deadlifts: {
    barbell: {
      url: EQUIPMENT_URLS.barbell,
      leftGripOffsetCm: DEFAULT_FIST_GRIP_CM,
      rightGripOffsetCm: DEFAULT_FIST_GRIP_CM,
      sleeveStartX: 0.685,
      plates: [EQUIPMENT_PLATES.kg20, EQUIPMENT_PLATES.kg10],
      scale: 1,
    },
  },
  "leg-extensions": {
    stationary: [
      {
        url: EQUIPMENT_URLS.adjustableBench,
        offset: [0, 0, -0.105],
        scale: 1,
        scaleZWithBody: true,
        backrestAngleDeg: 78,
        seatAngleDeg: 8,
      },
    ],
  },
  "chair-dips": {
    stationary: [
      {
        url: EQUIPMENT_URLS.flatBench,
        offset: [0, 0, -0.311],
        scale: 1,
        rotationY: Math.PI / 2,
        scaleZWithBody: true,
      },
    ],
  },
  "table-rows": { legacySupport: "table-rows" },
  "pull-ups": { legacySupport: "pull-ups" },
};
