import * as THREE from "three";
import { getMuscleTone } from "../../dashboard/utils/dashboardUtils";

export const ALL_REGIONS = [
  "chest",
  "triceps",
  "biceps",
  "forearms",
  "shoulders",
  "core",
  "back",
  "glutes",
  "quads",
  "hamstrings",
  "calves",
] as const;

export type MuscleRegion = (typeof ALL_REGIONS)[number];

export { ANATOMY_PALETTE } from "../anatomyPalette";

export interface ArmBound {
  origin: THREE.Vector3 | null;
  dir: THREE.Vector3 | null;
  minT: number;
  maxT: number;
}

export interface AnatomyFrame {
  primaryBoneIndices: Int16Array;
  upAxis: THREE.Vector3;
  frontAxis: THREE.Vector3;
  leftAxis: THREE.Vector3;
  boneCentroids: Map<string, THREE.Vector3>;
  torso: {
    center: THREE.Vector3;
    minUp: number;
    maxUp: number;
    halfWidth: number;
  };
  armBounds: Record<"left" | "right", ArmBound>;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x >= edge1 ? 1 : 0;
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Normalizes UI muscle labels (e.g. "Front shoulders", "Triceps", "Pectoralis Major")
 * into anatomical sub-regions that can be isolated independently on rigged 3D meshes.
 */
export function resolveMuscleRegions(muscles: string[] = []): Set<MuscleRegion> {
  const regions = new Set<MuscleRegion>();
  for (const raw of muscles) {
    const label = String(raw || "").toLowerCase();
    if (!label) continue;
    if (/chest|pec/.test(label)) regions.add("chest");
    else if (/tricep/.test(label)) regions.add("triceps");
    else if (/bicep/.test(label)) regions.add("biceps");
    else if (/forearm|grip|wrist/.test(label)) regions.add("forearms");
    else if (/upper trap/.test(label)) regions.add("back");
    else if (/shoulder|delt|trap/.test(label)) regions.add("shoulders");
    else if (/core|ab|oblique|plank/.test(label)) regions.add("core");
    else if (/back|lat|rhomboid|erector|spine/.test(label)) regions.add("back");
    else if (/glute/.test(label)) regions.add("glutes");
    else if (/quad/.test(label)) regions.add("quads");
    else if (/hamstring/.test(label)) regions.add("hamstrings");
    else if (/calf|calves|gastroc|soleus/.test(label)) regions.add("calves");
    else if (/leg/.test(label)) {
      regions.add("quads");
      regions.add("hamstrings");
      regions.add("glutes");
    } else if (/arm/.test(label)) {
      regions.add("triceps");
      regions.add("biceps");
    }
  }
  return regions;
}

/** Maps an anatomical sub-region back to its theme palette key. */
export function regionToTone(region: MuscleRegion | string): string {
  switch (region) {
    case "chest":
      return "chest";
    case "triceps":
    case "biceps":
    case "forearms":
      return "arms";
    case "shoulders":
      return "shoulders";
    case "core":
      return "core";
    case "back":
      return "back";
    case "quads":
    case "hamstrings":
    case "glutes":
    case "calves":
      return "legs";
    default:
      return "neutral";
  }
}

/**
 * Matches a mesh or material name directly when a segmented `.glb` exports
 * dedicated named anatomical sub-meshes/materials (e.g. "Triceps_Brachii").
 */
export function resolveNamedMuscleRegion(name?: string | null): MuscleRegion | null {
  const lower = String(name || "")
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  if (!lower) return null;
  // Check lower-body compound names before the broad biceps match.
  if (/hamstring|biceps?_femoris|semitendinosus|semimembranosus/.test(lower)) return "hamstrings";
  if (/chest|pectoral|pec_/.test(lower)) return "chest";
  if (/tricep/.test(lower)) return "triceps";
  if (/bicep|brachialis/.test(lower)) return "biceps";
  if (/forearm|brachioradialis/.test(lower)) return "forearms";
  if (/deltoid|shoulder/.test(lower)) return "shoulders";
  if (/rectus_ab|abdom|oblique|core/.test(lower)) return "core";
  if (/latissimus|rhomboid|trapezius|erector|back/.test(lower)) return "back";
  if (/glute/.test(lower)) return "glutes";
  if (/quadricep|rectus_femoris|vastus/.test(lower)) return "quads";
  if (/hamstring|biceps_femoris/.test(lower)) return "hamstrings";
  if (/calf|gastroc|soleus/.test(lower)) return "calves";
  return null;
}

interface BoneSample {
  x: number;
  y: number;
  z: number;
  count: number;
}

function addBoneSample(map: Map<string, BoneSample>, key: string, x: number, y: number, z: number) {
  let entry = map.get(key);
  if (!entry) {
    entry = { x: 0, y: 0, z: 0, count: 0 };
    map.set(key, entry);
  }
  entry.x += x;
  entry.y += y;
  entry.z += z;
  entry.count += 1;
}

function getAvgBonePos(map: Map<string, BoneSample>, pattern: RegExp): THREE.Vector3 | null {
  let x = 0;
  let y = 0;
  let z = 0;
  let count = 0;
  for (const [name, entry] of map.entries()) {
    if (!pattern.test(name) || !entry.count) continue;
    x += entry.x;
    y += entry.y;
    z += entry.z;
    count += entry.count;
  }
  if (!count) return null;
  return new THREE.Vector3(x / count, y / count, z / count);
}

/**
 * Infers character bind-pose anatomical axes (`upAxis`, `frontAxis`, `leftAxis`),
 * bone centroids, arm spans, and torso V-taper frame directly from mesh vertex weights.
 */
export function buildAnatomyFrame(
  geometry: THREE.BufferGeometry,
  boneNames: string[],
): AnatomyFrame {
  const posAttr = geometry.attributes.position;
  const skinIndex = geometry.attributes.skinIndex;
  const skinWeight = geometry.attributes.skinWeight;
  const vertexCount = posAttr.count;

  const primaryBoneIndices = new Int16Array(vertexCount);
  const boneTotals = new Map<string, BoneSample>();

  for (let v = 0; v < vertexCount; v += 1) {
    let bestBone = -1;
    let bestWeight = -1;
    for (let lane = 0; lane < 4; lane += 1) {
      const w = skinWeight.getComponent(v, lane);
      if (w > bestWeight) {
        bestWeight = w;
        bestBone = skinIndex.getComponent(v, lane);
      }
    }
    primaryBoneIndices[v] = bestBone;
    const boneName = boneNames[bestBone] || "";
    if (boneName) {
      addBoneSample(boneTotals, boneName, posAttr.getX(v), posAttr.getY(v), posAttr.getZ(v));
    }
  }

  const headPos = getAvgBonePos(boneTotals, /head|neck/);
  const lowerPos = getAvgBonePos(boneTotals, /foot|toebase|hips/);
  const upAxis =
    headPos && lowerPos ? headPos.clone().sub(lowerPos).normalize() : new THREE.Vector3(0, 1, 0);

  const leftArmPos = getAvgBonePos(boneTotals, /left.*shoulder|left.*upleg|left.*arm/);
  const rightArmPos = getAvgBonePos(boneTotals, /right.*shoulder|right.*upleg|right.*arm/);
  let leftAxis = new THREE.Vector3(1, 0, 0);
  if (leftArmPos && rightArmPos) {
    const rawLeft = leftArmPos.clone().sub(rightArmPos);
    rawLeft.addScaledVector(upAxis, -rawLeft.dot(upAxis));
    if (rawLeft.lengthSq() > 1e-6) {
      leftAxis = rawLeft.normalize();
    }
  }

  // Derive frontAxis orthogonal to leftAxis & upAxis so toe-out in bind pose never skews torso symmetry.
  const frontAxis = new THREE.Vector3().crossVectors(leftAxis, upAxis);
  if (frontAxis.lengthSq() > 1e-6) {
    frontAxis.normalize();
  } else {
    frontAxis.set(0, 0, 1);
  }
  const toePos = getAvgBonePos(boneTotals, /toebase/);
  const footPos = getAvgBonePos(boneTotals, /foot/) || getAvgBonePos(boneTotals, /leg/);
  if (toePos && footPos) {
    const rawFront = toePos.clone().sub(footPos);
    rawFront.addScaledVector(upAxis, -rawFront.dot(upAxis));
    if (rawFront.lengthSq() > 1e-6 && frontAxis.dot(rawFront) < 0) {
      frontAxis.negate();
    }
  }

  const boneCentroids = new Map<string, THREE.Vector3>();
  for (const [name, entry] of boneTotals.entries()) {
    if (entry.count > 0) {
      boneCentroids.set(
        name,
        new THREE.Vector3(entry.x / entry.count, entry.y / entry.count, entry.z / entry.count),
      );
    }
  }

  // Torso bounds along upAxis and leftAxis (for smooth chest contours and V-shape core).
  const spine2Center = getAvgBonePos(boneTotals, /spine2/);
  const spine1Center = getAvgBonePos(boneTotals, /spine1/);
  const hipsCenter = getAvgBonePos(boneTotals, /hips/);
  const torsoCenter = (spine1Center || spine2Center || hipsCenter || new THREE.Vector3()).clone();
  let torsoMinUp = Infinity;
  let torsoMaxUp = -Infinity;
  let torsoMinLat = Infinity;
  let torsoMaxLat = -Infinity;
  const rel = new THREE.Vector3();

  for (let v = 0; v < vertexCount; v += 1) {
    const bName = boneNames[primaryBoneIndices[v]] || "";
    if (!/(hips|spine)/.test(bName)) continue;
    rel.set(posAttr.getX(v), posAttr.getY(v), posAttr.getZ(v)).sub(torsoCenter);
    const u = rel.dot(upAxis);
    const lat = rel.dot(leftAxis);
    if (u < torsoMinUp) torsoMinUp = u;
    if (u > torsoMaxUp) torsoMaxUp = u;
    if (/(spine1|spine2)/.test(bName)) {
      if (lat < torsoMinLat) torsoMinLat = lat;
      if (lat > torsoMaxLat) torsoMaxLat = lat;
    }
  }
  if (!Number.isFinite(torsoMinUp) || torsoMaxUp <= torsoMinUp) {
    torsoMinUp = -0.38;
    torsoMaxUp = 0.3;
  }
  let torsoHalfWidth = 0.18;
  if (Number.isFinite(torsoMinLat) && Number.isFinite(torsoMaxLat) && torsoMaxLat > torsoMinLat) {
    const latMidOffset = (torsoMinLat + torsoMaxLat) * 0.5;
    torsoCenter.addScaledVector(leftAxis, latMidOffset);
    torsoHalfWidth = Math.max((torsoMaxLat - torsoMinLat) * 0.5, 0.05);
  }

  // Longitudinal arm bounds from proximal shoulder to distal elbow.
  const armBounds: Record<"left" | "right", ArmBound> = {
    left: { origin: null, dir: null, minT: 0, maxT: 1 },
    right: { origin: null, dir: null, minT: 0, maxT: 1 },
  };
  for (const side of ["left", "right"] as const) {
    const shoulder = getAvgBonePos(boneTotals, new RegExp(`${side}.*shoulder`));
    const arm = getAvgBonePos(boneTotals, new RegExp(`${side}.*arm$`));
    const forearm = getAvgBonePos(boneTotals, new RegExp(`${side}.*forearm`));
    if (arm && (shoulder || forearm)) {
      const start = shoulder || arm;
      const end = forearm || arm;
      const dir = end.clone().sub(start).normalize();
      let minT = Infinity;
      let maxT = -Infinity;
      const armRegex = new RegExp(`${side}.*arm$`);
      for (let v = 0; v < vertexCount; v += 1) {
        const bName = boneNames[primaryBoneIndices[v]] || "";
        if (!armRegex.test(bName)) continue;
        const t =
          (posAttr.getX(v) - arm.x) * dir.x +
          (posAttr.getY(v) - arm.y) * dir.y +
          (posAttr.getZ(v) - arm.z) * dir.z;
        if (t < minT) minT = t;
        if (t > maxT) maxT = t;
      }
      armBounds[side] = { origin: arm, dir, minT, maxT };
    }
  }

  return {
    primaryBoneIndices,
    upAxis,
    frontAxis,
    leftAxis,
    boneCentroids,
    torso: {
      center: torsoCenter,
      minUp: torsoMinUp,
      maxUp: torsoMaxUp,
      halfWidth: torsoHalfWidth,
    },
    armBounds,
  };
}

const _torsoRel = new THREE.Vector3();
const _armRel = new THREE.Vector3();

/**
 * Computes continuous `[0..1]` anatomical region weights across all 4 skinning lanes
 * so muscle highlights feather into soft, even gradients without sharp polygon steps.
 */
export function computeVertexRegionWeights(
  boneNames: string[],
  boneIndices: number[],
  boneWeights: number[],
  pos: THREE.Vector3,
  normal: THREE.Vector3,
  frame: AnatomyFrame,
  outWeights: Partial<Record<MuscleRegion, number>> = {},
): Record<MuscleRegion, number> {
  const weights = outWeights as Record<MuscleRegion, number>;
  for (const r of ALL_REGIONS) weights[r] = 0;

  const { upAxis, frontAxis, leftAxis, torso, armBounds } = frame;
  const frontNormal = normal.dot(frontAxis);
  const upNormal = normal.dot(upAxis);
  const leftNormal = normal.dot(leftAxis);

  // Smooth directional wraps across the mesh surface.
  const frontGrad = smoothstep(-0.14, 0.44, frontNormal);
  const backGrad = smoothstep(-0.14, 0.44, -frontNormal);

  // Torso-normalized coordinates for pectoral curve & V-shape core/abs.
  _torsoRel.copy(pos).sub(torso.center);
  const torsoU = THREE.MathUtils.clamp(
    (_torsoRel.dot(upAxis) - torso.minUp) / Math.max(torso.maxUp - torso.minUp, 0.001),
    0,
    1,
  );
  const torsoLat = Math.abs(_torsoRel.dot(leftAxis)) / Math.max(torso.halfWidth, 0.05);

  // Chest: smooth pectoral band across the upper torso (`torsoU` ~ 0.62..0.95) with subtle sternum separation.
  const pecLowEdge = 0.64 - 0.04 * smoothstep(0.15, 0.75, torsoLat);
  const chestBand =
    smoothstep(pecLowEdge - 0.09, pecLowEdge + 0.07, torsoU) * (1 - smoothstep(0.88, 0.99, torsoU));
  const sternumFade = 0.68 + 0.32 * smoothstep(0.0, 0.12, torsoLat);
  const chestWidthMask = (1 - smoothstep(0.72, 1.05, torsoLat)) * sternumFade;

  // Core: athletic V-shape tapering smoothly downward from upper ribs (`torsoU ~ 0.68`) to pelvis (`torsoU ~ 0.08`).
  const coreVertBand = smoothstep(0.08, 0.24, torsoU) * (1 - smoothstep(0.58, 0.74, torsoU));
  const vTaperWidth = THREE.MathUtils.lerp(0.24, 0.76, smoothstep(0.1, 0.62, torsoU));
  const coreVShape = 1 - smoothstep(vTaperWidth - 0.18, vTaperWidth + 0.14, torsoLat);

  for (let lane = 0; lane < 4; lane += 1) {
    const w = boneWeights[lane];
    if (w <= 0.001) continue;
    const boneName = boneNames[boneIndices[lane]] || "";
    if (!boneName || /head|neck|hand|thumb|index|middle|ring|pinky|toe|foot/.test(boneName))
      continue;

    if (/forearm/.test(boneName)) {
      weights.forearms += w;
      continue;
    }

    if (/arm$/.test(boneName)) {
      const side = /left/.test(boneName) ? "left" : /right/.test(boneName) ? "right" : null;
      const armInfo = side ? armBounds[side] : null;
      let ratio = 0.5;
      if (armInfo?.origin && armInfo.dir && armInfo.maxT > armInfo.minT) {
        const t = _armRel.copy(pos).sub(armInfo.origin).dot(armInfo.dir);
        ratio = THREE.MathUtils.clamp((t - armInfo.minT) / (armInfo.maxT - armInfo.minT), 0, 1);
      }
      const outwardDot = side === "left" ? leftNormal : -leftNormal;

      // Smoothly taper along the upper arm away from shoulder and elbow joints.
      const shoulderCapWeight =
        (1 - smoothstep(0.14, 0.36, ratio)) *
        smoothstep(-0.22, 0.32, Math.max(upNormal, outwardDot, frontNormal));
      const midArmEnvelope = smoothstep(0.14, 0.34, ratio) * (1 - smoothstep(0.72, 0.9, ratio));
      // Triceps wraps both the posterior surface and the lateral head while staying clear of the anterior biceps.
      const tricepsWrap =
        Math.max(backGrad, smoothstep(0.08, 0.55, outwardDot) * 0.9) *
        (1 - smoothstep(0.12, 0.48, frontNormal));

      weights.shoulders += w * shoulderCapWeight;
      weights.triceps += w * midArmEnvelope * tricepsWrap;
      weights.biceps += w * midArmEnvelope * frontGrad;
      continue;
    }

    if (/shoulder/.test(boneName)) {
      const outwardDot = /left/.test(boneName) ? leftNormal : -leftNormal;
      const frontDeltoid =
        smoothstep(-0.2, 0.28, frontNormal) *
        smoothstep(-0.25, 0.25, Math.max(outwardDot, upNormal));
      const rearShoulder = smoothstep(0.05, 0.45, -frontNormal);
      weights.shoulders += w * frontDeltoid;
      weights.back += w * rearShoulder;
      continue;
    }

    if (/spine2/.test(boneName)) {
      weights.chest += w * frontGrad * chestBand * chestWidthMask;
      weights.core += w * frontGrad * coreVertBand * coreVShape * 0.45;
      weights.back += w * backGrad;
      continue;
    }

    if (/spine1|spine$/.test(boneName)) {
      weights.core += w * frontGrad * coreVertBand * coreVShape;
      weights.chest += w * frontGrad * chestBand * chestWidthMask * 0.35;
      weights.back += w * backGrad;
      continue;
    }

    if (/hips/.test(boneName)) {
      weights.core += w * frontGrad * coreVertBand * coreVShape;
      weights.glutes += w * backGrad * smoothstep(0.05, 0.45, -torsoU + 0.45);
      continue;
    }

    if (/upleg/.test(boneName)) {
      weights.quads += w * frontGrad;
      weights.hamstrings += w * backGrad;
      continue;
    }

    if (/leg$/.test(boneName)) {
      weights.calves += w * backGrad;
    }
  }

  for (const r of ALL_REGIONS) {
    weights[r] = THREE.MathUtils.clamp(weights[r], 0, 1);
  }
  return weights;
}

/**
 * Classifies a single vertex into its strongest anatomical region label
 * (used for unit checks and discrete fallbacks).
 */
export function classifyVertexRegion(
  boneName: string,
  pos: THREE.Vector3,
  normal: THREE.Vector3,
  frame: AnatomyFrame,
): MuscleRegion | "neutral" {
  if (!boneName || /head|neck|hand|thumb|index|middle|ring|pinky|toe|foot/.test(boneName)) {
    return "neutral";
  }
  const weights = computeVertexRegionWeights(
    [boneName],
    [0, 0, 0, 0],
    [1, 0, 0, 0],
    pos,
    normal,
    frame,
  );
  let bestRegion: MuscleRegion | "neutral" = "neutral";
  let bestWeight = 0.22;
  for (const r of ALL_REGIONS) {
    if (weights[r] > bestWeight) {
      bestWeight = weights[r];
      bestRegion = r;
    }
  }
  return bestRegion;
}

/**
 * Blends smooth per-vertex color from continuous anatomical region weights,
 * preserving natural gradient falloffs across muscle borders and bone joints.
 */
export function blendVertexRegionColor({
  regionWeights,
  musclesVisible,
  activeRegions,
  selectedRegions,
  isolationMode,
  fallbackActiveTones,
  toneColors,
  baseNeutralColor,
  outColor,
}: {
  regionWeights: Partial<Record<MuscleRegion, number>>;
  musclesVisible: boolean;
  activeRegions: Set<MuscleRegion>;
  selectedRegions: Set<MuscleRegion>;
  isolationMode: boolean;
  fallbackActiveTones: Set<string>;
  toneColors: Record<string, THREE.Color>;
  baseNeutralColor?: THREE.Color;
  outColor: THREE.Color;
}): THREE.Color {
  const neutralColor = toneColors.neutral;
  if (!musclesVisible) {
    outColor.copy(neutralColor);
    return outColor;
  }

  const baseNeutral = baseNeutralColor || neutralColor;

  let accumR = 0;
  let accumG = 0;
  let accumB = 0;
  let totalHighlight = 0;

  for (const region of ALL_REGIONS) {
    const w = regionWeights[region] || 0;
    if (w <= 0.002) continue;

    const baseTone = regionToTone(region);
    const isTarget =
      isolationMode && selectedRegions.size > 0
        ? selectedRegions.has(region)
        : activeRegions.size > 0
          ? activeRegions.has(region)
          : fallbackActiveTones.has(baseTone);

    if (!isTarget) continue;

    const c = toneColors[region] || toneColors[baseTone] || neutralColor;
    accumR += c.r * w;
    accumG += c.g * w;
    accumB += c.b * w;
    totalHighlight += w;
  }

  if (totalHighlight <= 0.002) {
    outColor.copy(baseNeutral);
    return outColor;
  }

  const avgR = accumR / totalHighlight;
  const avgG = accumG / totalHighlight;
  const avgB = accumB / totalHighlight;
  const blendAlpha = THREE.MathUtils.clamp(totalHighlight, 0, 1);

  outColor.setRGB(
    THREE.MathUtils.lerp(baseNeutral.r, avgR, blendAlpha),
    THREE.MathUtils.lerp(baseNeutral.g, avgG, blendAlpha),
    THREE.MathUtils.lerp(baseNeutral.b, avgB, blendAlpha),
  );
  return outColor;
}

/**
 * Determines which highlight color tone applies for a discrete anatomical region
 * (used for segmented Option B named meshes/materials).
 */
export function resolveRegionDisplayTone({
  region,
  musclesVisible,
  activeRegions,
  selectedRegions,
  isolationMode,
  fallbackActiveTones,
}: {
  region: MuscleRegion | "neutral" | null | undefined;
  musclesVisible: boolean;
  activeRegions: Set<MuscleRegion>;
  selectedRegions: Set<MuscleRegion>;
  isolationMode: boolean;
  fallbackActiveTones: Set<string>;
}): { tone: string; dimmed: boolean } {
  if (!musclesVisible || !region || region === "neutral") {
    return { tone: "neutral", dimmed: false };
  }

  const baseTone = regionToTone(region);
  const isWorked =
    activeRegions.size > 0 ? activeRegions.has(region) : fallbackActiveTones.has(baseTone);

  if (isolationMode && selectedRegions.size > 0) {
    if (selectedRegions.has(region)) {
      return { tone: baseTone !== "neutral" ? baseTone : getMuscleTone(region), dimmed: false };
    }
    return { tone: "neutral", dimmed: true };
  }

  if (isWorked) {
    return { tone: baseTone, dimmed: false };
  }
  return { tone: "neutral", dimmed: false };
}
