import * as THREE from "three";

export type LimbSide = "Left" | "Right";
export type FingerName = "Thumb" | "Index" | "Middle" | "Ring" | "Pinky";

export interface FingerChain {
  name: FingerName;
  bones: [THREE.Bone, THREE.Bone, THREE.Bone];
}

export interface ArmRig {
  side: LimbSide;
  sign: 1 | -1;
  shoulder: THREE.Bone;
  arm: THREE.Bone;
  foreArm: THREE.Bone;
  hand: THREE.Bone;
  handMiddle1: THREE.Bone | null;
  fingers: FingerChain[];
  /** Segment lengths measured in character-root metric space (independent of root scale). */
  upperLength: number;
  lowerLength: number;
  clavicleLength: number;
  /** Bone-local axis pointing from this bone to its primary child. */
  shoulderChildAxis: THREE.Vector3;
  armChildAxis: THREE.Vector3;
  foreArmChildAxis: THREE.Vector3;
  handChildAxis: THREE.Vector3;
}

export interface LegRig {
  side: LimbSide;
  sign: 1 | -1;
  upLeg: THREE.Bone;
  leg: THREE.Bone;
  foot: THREE.Bone;
  toeBase: THREE.Bone | null;
  thighLength: number;
  shinLength: number;
  footLength: number;
  upLegChildAxis: THREE.Vector3;
  legChildAxis: THREE.Vector3;
  footChildAxis: THREE.Vector3;
}

export interface BoneRest {
  localPos: THREE.Vector3;
  localQuat: THREE.Quaternion;
  /** Bone world rotation in character-root space at rest/bind pose. */
  rootQuat: THREE.Quaternion;
}

export interface HumanoidRig {
  root: THREE.Object3D;
  skinnedMesh: THREE.SkinnedMesh | null;
  bones: THREE.Bone[];
  byName: Map<string, THREE.Bone>;
  rest: Map<THREE.Bone, BoneRest>;
  hips: THREE.Bone;
  spine: THREE.Bone | null;
  spine1: THREE.Bone | null;
  spine2: THREE.Bone | null;
  neck: THREE.Bone | null;
  head: THREE.Bone | null;
  leftArm: ArmRig;
  rightArm: ArmRig;
  leftLeg: LegRig;
  rightLeg: LegRig;
  /** Cached armature scale factor (e.g. 0.01 for Mixamo centimetre rigs). */
  armatureScale: number;
  /** Reusable transform scratch buffers (updated once per solver pass). */
  rootMatrixWorld: THREE.Matrix4;
  rootMatrixWorldInv: THREE.Matrix4;
}

const FINGERS: FingerName[] = ["Thumb", "Index", "Middle", "Ring", "Pinky"];

/**
 * Strips common skeletal namespace/export prefixes (`mixamorig`, `mixamorig:`, etc.)
 * so the procedural rig auto-configures cleanly across compatible humanoid GLBs.
 */
export function normalizeBoneName(rawName: string): string {
  return rawName
    .replace(/^mixamorig[:_]?/i, "")
    .replace(/^.*:/, "")
    .trim();
}

function getWorldPosInRoot(
  bone: THREE.Object3D,
  rootInv: THREE.Matrix4,
  out: THREE.Vector3,
): THREE.Vector3 {
  bone.getWorldPosition(out).applyMatrix4(rootInv);
  return out;
}

function measureLocalChildAxis(
  child: THREE.Object3D | null,
  fallback: THREE.Vector3,
): THREE.Vector3 {
  if (!child || child.position.lengthSq() < 1e-8) {
    return fallback.clone().normalize();
  }
  return child.position.clone().normalize();
}

function computeRootQuat(
  bone: THREE.Object3D,
  rootWorldQuatInv: THREE.Quaternion,
): THREE.Quaternion {
  const q = new THREE.Quaternion();
  bone.getWorldQuaternion(q);
  return q.premultiply(rootWorldQuatInv).normalize();
}

/**
 * Self-configuring humanoid bone mapper inspired by FocalRig's runtime hierarchy discovery.
 * Measures exact limb lengths in character-root metric space (floor Y=0, +Y up, +Z forward)
 * so solvers behave identically regardless of armature unit scaling (cm vs m) or scene placement.
 */
export function buildHumanoidRig(root: THREE.Object3D): HumanoidRig | null {
  root.updateMatrixWorld(true);
  const rootMatrixWorld = root.matrixWorld.clone();
  const rootMatrixWorldInv = rootMatrixWorld.clone().invert();
  const rootWorldQuatInv = new THREE.Quaternion();
  root.getWorldQuaternion(rootWorldQuatInv).invert();

  const bones: THREE.Bone[] = [];
  const byName = new Map<string, THREE.Bone>();
  let skinnedMesh: THREE.SkinnedMesh | null = null;

  root.traverse((obj) => {
    if (!skinnedMesh && (obj as THREE.SkinnedMesh).isSkinnedMesh) {
      skinnedMesh = obj as THREE.SkinnedMesh;
    }
    if ((obj as THREE.Bone).isBone) {
      const bone = obj as THREE.Bone;
      bones.push(bone);
      const key = normalizeBoneName(bone.name);
      if (key && !byName.has(key)) {
        byName.set(key, bone);
      }
    }
  });

  const req = (name: string): THREE.Bone | null => byName.get(name) ?? null;
  const hips = req("Hips");
  if (!hips) return null;

  const rest = new Map<THREE.Bone, BoneRest>();
  for (const bone of bones) {
    rest.set(bone, {
      localPos: bone.position.clone(),
      localQuat: bone.quaternion.clone(),
      rootQuat: computeRootQuat(bone, rootWorldQuatInv),
    });
  }

  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const distInRoot = (a: THREE.Bone, b: THREE.Bone): number => {
    getWorldPosInRoot(a, rootMatrixWorldInv, pA);
    getWorldPosInRoot(b, rootMatrixWorldInv, pB);
    return pA.distanceTo(pB);
  };

  const buildArm = (side: LimbSide, sign: 1 | -1): ArmRig | null => {
    const shoulder = req(`${side}Shoulder`);
    const arm = req(`${side}Arm`);
    const foreArm = req(`${side}ForeArm`);
    const hand = req(`${side}Hand`);
    if (!shoulder || !arm || !foreArm || !hand) return null;

    const handMiddle1 = req(`${side}HandMiddle1`);
    const fingers: FingerChain[] = [];
    for (const fName of FINGERS) {
      const b1 = req(`${side}Hand${fName}1`);
      const b2 = req(`${side}Hand${fName}2`);
      const b3 = req(`${side}Hand${fName}3`);
      if (b1 && b2 && b3) {
        fingers.push({ name: fName, bones: [b1, b2, b3] });
      }
    }

    return {
      side,
      sign,
      shoulder,
      arm,
      foreArm,
      hand,
      handMiddle1,
      fingers,
      clavicleLength: distInRoot(shoulder, arm),
      upperLength: distInRoot(arm, foreArm),
      lowerLength: distInRoot(foreArm, hand),
      shoulderChildAxis: measureLocalChildAxis(arm, new THREE.Vector3(0, 1, 0)),
      armChildAxis: measureLocalChildAxis(foreArm, new THREE.Vector3(0, 1, 0)),
      foreArmChildAxis: measureLocalChildAxis(hand, new THREE.Vector3(0, 1, 0)),
      handChildAxis: measureLocalChildAxis(handMiddle1, new THREE.Vector3(0, 1, 0)),
    };
  };

  const buildLeg = (side: LimbSide, sign: 1 | -1): LegRig | null => {
    const upLeg = req(`${side}UpLeg`);
    const leg = req(`${side}Leg`);
    const foot = req(`${side}Foot`);
    if (!upLeg || !leg || !foot) return null;
    const toeBase = req(`${side}ToeBase`);

    return {
      side,
      sign,
      upLeg,
      leg,
      foot,
      toeBase,
      thighLength: distInRoot(upLeg, leg),
      shinLength: distInRoot(leg, foot),
      footLength: toeBase ? distInRoot(foot, toeBase) : 0.17,
      upLegChildAxis: measureLocalChildAxis(leg, new THREE.Vector3(0, 1, 0)),
      legChildAxis: measureLocalChildAxis(foot, new THREE.Vector3(0, 1, 0)),
      footChildAxis: measureLocalChildAxis(toeBase, new THREE.Vector3(0, 1, 0)),
    };
  };

  const leftArm = buildArm("Left", 1);
  const rightArm = buildArm("Right", -1);
  const leftLeg = buildLeg("Left", 1);
  const rightLeg = buildLeg("Right", -1);
  if (!leftArm || !rightArm || !leftLeg || !rightLeg) return null;

  // Infer armature unit scale relative to root (Mixamo uses 0.01 cm -> m).
  const parentObj = hips.parent;
  const parentScale = new THREE.Vector3(1, 1, 1);
  if (parentObj) {
    parentObj.getWorldScale(parentScale);
  }
  const rootScale = new THREE.Vector3(1, 1, 1);
  root.getWorldScale(rootScale);
  const armatureScale = rootScale.x > 1e-6 ? parentScale.x / rootScale.x : 1;

  return {
    root,
    skinnedMesh,
    bones,
    byName,
    rest,
    hips,
    spine: req("Spine"),
    spine1: req("Spine1"),
    spine2: req("Spine2"),
    neck: req("Neck"),
    head: req("Head"),
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    armatureScale: armatureScale > 1e-6 ? armatureScale : 1,
    rootMatrixWorld,
    rootMatrixWorldInv,
  };
}
