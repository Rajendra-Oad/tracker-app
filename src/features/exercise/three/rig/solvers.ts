import * as THREE from "three";
import type { FingerChain } from "./boneMap";

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _vD = new THREE.Vector3();
const _vE = new THREE.Vector3();
const _vF = new THREE.Vector3();
const _vG = new THREE.Vector3();
const _vH = new THREE.Vector3();
const _vI = new THREE.Vector3();
const _vJ = new THREE.Vector3();
const _aimPosA = new THREE.Vector3();
const _aimPosB = new THREE.Vector3();
const _aimCurDir = new THREE.Vector3();
const _aimTargetDir = new THREE.Vector3();
const _qA = new THREE.Quaternion();
const _qB = new THREE.Quaternion();
const _qC = new THREE.Quaternion();
const _qD = new THREE.Quaternion();
const _qE = new THREE.Quaternion();
const _aimSwing = new THREE.Quaternion();
const _aimCurQuat = new THREE.Quaternion();
const _aimNextQuat = new THREE.Quaternion();
const _ikSaveRoot = new THREE.Quaternion();
const _ikSaveMid = new THREE.Quaternion();
const _mat = new THREE.Matrix4();

export interface TwoBoneIKOptions {
  /** Soft-extension knee/elbow transition start as a fraction of L1+L2 (prevents popping). */
  softRatio?: number;
  /** Maximum permitted reach as a fraction of L1+L2 (never stretches bones!). */
  maxReachRatio?: number;
  /** Blend weight in [0, 1] relative to incoming base animation pose. */
  weight?: number;
}

export interface TwoBoneIKResult {
  reachedDistance: number;
  clamped: boolean;
  bendAngleDeg: number;
}

/**
 * Exponential delta-time damping factor (frame-rate independent).
 * When `snap` is true or `dt <= 0`, returns 1 so pause/seek/replay stay deterministic.
 */
export function expBlendAlpha(lambda: number, dt: number, snap: boolean): number {
  if (snap || dt <= 0) return 1;
  return 1 - Math.exp(-lambda * Math.min(dt, 0.05));
}

export function dampScalar(
  current: number,
  target: number,
  lambda: number,
  dt: number,
  snap: boolean,
): number {
  return current + (target - current) * expBlendAlpha(lambda, dt, snap);
}

export function dampVector3(
  current: THREE.Vector3,
  target: THREE.Vector3,
  lambda: number,
  dt: number,
  snap: boolean,
): THREE.Vector3 {
  return current.lerp(target, expBlendAlpha(lambda, dt, snap));
}

export function dampQuaternion(
  current: THREE.Quaternion,
  target: THREE.Quaternion,
  lambda: number,
  dt: number,
  snap: boolean,
): THREE.Quaternion {
  return current.slerp(target, expBlendAlpha(lambda, dt, snap));
}

/**
 * Refresh `root`'s inverse world matrix once per procedural pass.
 * Solvers work in character-root metric space (+Y up, +Z forward, floor Y=0).
 */
export function syncRootSpace(
  root: THREE.Object3D,
  outRootMatrix: THREE.Matrix4,
  outRootInv: THREE.Matrix4,
  outRootQuatInv: THREE.Quaternion,
): void {
  root.updateMatrixWorld(true);
  outRootMatrix.copy(root.matrixWorld);
  outRootInv.copy(root.matrixWorld).invert();
  root.getWorldQuaternion(outRootQuatInv).invert();
}

export function getBoneRootPos(
  bone: THREE.Object3D,
  rootInv: THREE.Matrix4,
  out: THREE.Vector3,
): THREE.Vector3 {
  bone.getWorldPosition(out).applyMatrix4(rootInv);
  return out;
}

export function getBoneRootQuat(
  bone: THREE.Object3D,
  rootQuatInv: THREE.Quaternion,
  out: THREE.Quaternion,
): THREE.Quaternion {
  bone.getWorldQuaternion(out).premultiply(rootQuatInv).normalize();
  return out;
}

export function setBoneRootQuat(
  bone: THREE.Object3D,
  desiredRootQuat: THREE.Quaternion,
  rootQuatInv: THREE.Quaternion,
): void {
  const parent = bone.parent;
  if (!parent) {
    bone.quaternion.copy(desiredRootQuat).normalize();
  } else {
    // Convert desired root-space rotation into local bone space using parent's current root rotation.
    parent.getWorldQuaternion(_qE).premultiply(rootQuatInv).normalize().invert();
    bone.quaternion.copy(_qE).multiply(desiredRootQuat).normalize();
  }
  bone.updateMatrixWorld(true);
}

export function setBoneRootPos(
  bone: THREE.Object3D,
  desiredRootPos: THREE.Vector3,
  rootMatrix: THREE.Matrix4,
): void {
  const parent = bone.parent;
  _vJ.copy(desiredRootPos).applyMatrix4(rootMatrix);
  if (parent) {
    parent.updateMatrixWorld(true);
    _mat.copy(parent.matrixWorld).invert();
    _vJ.applyMatrix4(_mat);
  }
  bone.position.copy(_vJ);
  bone.updateMatrixWorld(true);
}

/**
 * Minimal-twist aim helper: rotates `bone` in character-root space so the current vector
 * pointing toward `child` aligns with `targetDirRoot`, preserving the clip's roll/twist.
 */
export function aimBoneRoot(
  bone: THREE.Object3D,
  child: THREE.Object3D,
  targetDirRoot: THREE.Vector3,
  rootInv: THREE.Matrix4,
  rootQuatInv: THREE.Quaternion,
  weight = 1,
): void {
  if (weight <= 1e-4) return;
  _aimTargetDir.copy(targetDirRoot);
  if (_aimTargetDir.lengthSq() < 1e-10) return;
  _aimTargetDir.normalize();

  getBoneRootPos(bone, rootInv, _aimPosA);
  getBoneRootPos(child, rootInv, _aimPosB);
  _aimCurDir.subVectors(_aimPosB, _aimPosA);
  if (_aimCurDir.lengthSq() < 1e-10) return;
  _aimCurDir.normalize();

  _aimSwing.setFromUnitVectors(_aimCurDir, _aimTargetDir);
  getBoneRootQuat(bone, rootQuatInv, _aimCurQuat);
  _aimNextQuat.copy(_aimSwing).multiply(_aimCurQuat).normalize();
  if (weight < 0.999) {
    _aimNextQuat.slerp(_aimCurQuat, 1 - weight).normalize();
  }
  setBoneRootQuat(bone, _aimNextQuat, rootQuatInv);
}

/**
 * Soft-extension distance compression prevents snapping/popping as a limb nears full reach
 * while guaranteeing strict non-stretching (`d <= maxReachRatio * (L1 + L2)`).
 */
export function softClampReach(
  rawDist: number,
  l1: number,
  l2: number,
  softRatio = 0.94,
  maxReachRatio = 0.994,
): { dist: number; clamped: boolean } {
  const minDist = Math.abs(l1 - l2) + 0.008;
  const maxSum = l1 + l2;
  const maxDist = maxSum * maxReachRatio;
  if (rawDist <= minDist) {
    return { dist: minDist, clamped: true };
  }
  const softStart = maxSum * softRatio;
  if (rawDist <= softStart) {
    return { dist: rawDist, clamped: false };
  }
  const headroom = Math.max(1e-5, maxDist - softStart);
  const excess = rawDist - softStart;
  const softDist = softStart + headroom * (1 - Math.exp(-excess / headroom));
  const clamped = rawDist > maxDist;
  return { dist: Math.min(maxDist, softDist), clamped };
}

/**
 * FocalRig-inspired analytical Two-Bone IK solver (zero allocations per frame).
 * Computes exact law-of-cosines elbow/knee placement in character-root metric space,
 * preserves the incoming clip's longitudinal twist, and never stretches bones.
 */
export function solveTwoBoneIK(
  rootBone: THREE.Bone,
  midBone: THREE.Bone,
  endBone: THREE.Bone,
  l1: number,
  l2: number,
  targetPosRoot: THREE.Vector3,
  poleDirRoot: THREE.Vector3,
  rootInv: THREE.Matrix4,
  rootQuatInv: THREE.Quaternion,
  options: TwoBoneIKOptions = {},
): TwoBoneIKResult {
  const softRatio = options.softRatio ?? 0.95;
  const maxReachRatio = options.maxReachRatio ?? 0.994;
  const weight = options.weight ?? 1;

  getBoneRootPos(rootBone, rootInv, _vE); // A (hip / shoulder)
  getBoneRootPos(midBone, rootInv, _vF); // B (knee / elbow)
  getBoneRootPos(endBone, rootInv, _vG); // C (ankle / wrist)

  // Save incoming base quaternions if blended below 1.
  const saveRootLocal = weight < 0.999 ? _ikSaveRoot.copy(rootBone.quaternion) : null;
  const saveMidLocal = weight < 0.999 ? _ikSaveMid.copy(midBone.quaternion) : null;

  _vH.subVectors(targetPosRoot, _vE);
  const rawDist = _vH.length();
  if (rawDist < 1e-6 || l1 < 1e-5 || l2 < 1e-5) {
    return { reachedDistance: rawDist, clamped: true, bendAngleDeg: 0 };
  }
  const { dist, clamped } = softClampReach(rawDist, l1, l2, softRatio, maxReachRatio);
  _vH.multiplyScalar(1 / rawDist); // unit direction A -> target

  // Project pole direction perpendicular to A -> target.
  const poleDot = poleDirRoot.dot(_vH);
  _vI.copy(poleDirRoot).addScaledVector(_vH, -poleDot);
  if (_vI.lengthSq() < 1e-8) {
    // Fallback to current bend plane if pole is collinear with limb axis.
    _vI.subVectors(_vF, _vE);
    _vI.addScaledVector(_vH, -_vI.dot(_vH));
    if (_vI.lengthSq() < 1e-8) _vI.set(0, 0, -1);
  }
  _vI.normalize();

  // Law of cosines for exact mid-joint position along A -> target + pole normal.
  const along = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
  const perpSq = Math.max(0, l1 * l1 - along * along);
  const perp = Math.sqrt(perpSq);

  // Desired mid-joint direction (A -> B').
  _vA.copy(_vH).multiplyScalar(along).addScaledVector(_vI, perp);
  aimBoneRoot(rootBone, midBone, _vA, rootInv, rootQuatInv, 1);

  // Re-read new mid-joint position so distal bone aims strictly at clamped target.
  getBoneRootPos(midBone, rootInv, _vF);
  _vB.copy(_vE).addScaledVector(_vH, dist).sub(_vF);
  aimBoneRoot(midBone, endBone, _vB, rootInv, rootQuatInv, 1);

  // Blend back toward incoming base animation if partial weight requested.
  if (saveRootLocal && saveMidLocal) {
    rootBone.quaternion.slerp(saveRootLocal, 1 - weight).normalize();
    rootBone.updateMatrixWorld(true);
    midBone.quaternion.slerp(saveMidLocal, 1 - weight).normalize();
    midBone.updateMatrixWorld(true);
  }

  // Report true interior flexion angle (0° = straight, 180° = folded).
  const cosBend = THREE.MathUtils.clamp((l1 * l1 + l2 * l2 - dist * dist) / (2 * l1 * l2), -1, 1);
  const bendAngleDeg = 180 - THREE.MathUtils.radToDeg(Math.acos(cosBend));
  return { reachedDistance: dist, clamped, bendAngleDeg };
}

/**
 * Swing-twist decomposition of `q` around unit `twistAxis`.
 * Guarantees `q = swing * twist` with twist purely around `twistAxis`.
 */
export function decomposeSwingTwist(
  q: THREE.Quaternion,
  twistAxis: THREE.Vector3,
  outSwing: THREE.Quaternion,
  outTwist: THREE.Quaternion,
): number {
  const dot = q.x * twistAxis.x + q.y * twistAxis.y + q.z * twistAxis.z;
  outTwist.set(twistAxis.x * dot, twistAxis.y * dot, twistAxis.z * dot, q.w);
  const lenSq = outTwist.lengthSq();
  if (lenSq < 1e-10) {
    outTwist.identity();
  } else {
    outTwist.normalize();
  }
  if (outTwist.w < 0) {
    outTwist.set(-outTwist.x, -outTwist.y, -outTwist.z, -outTwist.w);
  }
  outSwing.copy(q).multiply(_qA.copy(outTwist).invert()).normalize();
  return 2 * Math.atan2(Math.hypot(outTwist.x, outTwist.y, outTwist.z), Math.max(1e-7, outTwist.w));
}

/**
 * Anatomical joint limit clamp relative to a reference/rest local quaternion.
 * Returns `true` if the rotation exceeded limits and was clamped.
 */
export function clampSwingTwist(
  targetLocal: THREE.Quaternion,
  restLocal: THREE.Quaternion,
  twistAxisLocal: THREE.Vector3,
  maxSwingRad: number,
  minTwistRad: number,
  maxTwistRad: number,
): boolean {
  // Compute delta relative to rest pose.
  _qB.copy(restLocal).invert().multiply(targetLocal).normalize();
  if (_qB.w < 0) {
    _qB.set(-_qB.x, -_qB.y, -_qB.z, -_qB.w);
  }

  decomposeSwingTwist(_qB, twistAxisLocal, _qC, _qD);
  let clamped = false;

  const swingAngle = 2 * Math.acos(THREE.MathUtils.clamp(_qC.w, -1, 1));
  if (swingAngle > maxSwingRad && swingAngle > 1e-5) {
    const t = maxSwingRad / swingAngle;
    _qA.identity().slerp(_qC, t).normalize();
    _qC.copy(_qA);
    clamped = true;
  }

  // Signed twist angle around twistAxisLocal.
  const twistDot = _qD.x * twistAxisLocal.x + _qD.y * twistAxisLocal.y + _qD.z * twistAxisLocal.z;
  const signedTwist = 2 * Math.atan2(twistDot, _qD.w);
  const clampedTwist = THREE.MathUtils.clamp(signedTwist, minTwistRad, maxTwistRad);
  if (Math.abs(clampedTwist - signedTwist) > 1e-4) {
    _qD.setFromAxisAngle(twistAxisLocal, clampedTwist);
    clamped = true;
  }

  if (clamped) {
    targetLocal.copy(restLocal).multiply(_qC).multiply(_qD).normalize();
  }
  return clamped;
}

/**
 * Ground-flush palm + finger contact solver for prone floor exercises (e.g. push-ups, plank).
 * On the PREZIV Mixamo rig, both hands share local +Z pointing out the palm (toward floor -Y)
 * and local +Y pointing down the middle finger (+Z forward).
 * Flattens palm normal strictly to -Y (eliminating pinky hover/pronation roll) and seats fingers
 * along the floor without dipping below Y=0.
 */
export function solvePalmFloorContact(
  hand: THREE.Bone,
  foreArm: THREE.Bone,
  handMiddle1: THREE.Bone | null,
  fingers: FingerChain[],
  sideSign: 1 | -1,
  targetFwdRoot: THREE.Vector3,
  rootInv: THREE.Matrix4,
  rootQuatInv: THREE.Quaternion,
  options: {
    maxWristExtensionDeg?: number;
    fingerBoneFloorY?: number;
    thumbBoneFloorY?: number;
    weight?: number;
  } = {},
): { wristExtensionDeg: number; clamped: boolean } {
  const maxWristExt = options.maxWristExtensionDeg ?? 84;
  const fingerY = options.fingerBoneFloorY ?? 0.015;
  const thumbY = options.thumbBoneFloorY ?? 0.02;
  const weight = options.weight ?? 1;

  // Build exact orthonormal hand basis in character-root space:
  //   local +Y (fingers) = horizontal forward (with natural outward turn)
  //   local +Z (palm out) = straight down (0, -1, 0)
  //   local +X = localY × localZ
  const yAxis = _vA.set(targetFwdRoot.x, 0, targetFwdRoot.z).normalize();
  const zAxis = _vB.set(0, -1, 0);
  const xAxis = _vC.crossVectors(yAxis, zAxis).normalize();
  // Re-orthogonalize yAxis just in case.
  yAxis.crossVectors(zAxis, xAxis).normalize();
  _mat.makeBasis(xAxis, yAxis, zAxis);
  _qA.setFromRotationMatrix(_mat).normalize();

  // Check wrist extension angle against forearm direction and gently soften if beyond limit.
  getBoneRootPos(foreArm, rootInv, _vD);
  getBoneRootPos(hand, rootInv, _vE);
  _vF.subVectors(_vE, _vD).normalize(); // forearm direction (elbow -> wrist)
  const cosWrist = THREE.MathUtils.clamp(_vF.dot(yAxis), -1, 1);
  let wristExtensionDeg = THREE.MathUtils.radToDeg(Math.acos(cosWrist));
  let clamped = false;

  if (wristExtensionDeg > maxWristExt) {
    // Tilt the palm slightly downward toward the forearm axis only by the excess angle.
    const excessRad = THREE.MathUtils.degToRad(wristExtensionDeg - maxWristExt);
    _vG.crossVectors(yAxis, _vF);
    if (_vG.lengthSq() > 1e-8) {
      _vG.normalize();
      _qB.setFromAxisAngle(_vG, excessRad * 0.5);
      _qA.premultiply(_qB).normalize();
      wristExtensionDeg -= THREE.MathUtils.radToDeg(excessRad * 0.5);
      clamped = true;
    }
  }

  // Blend against incoming clip rotation.
  getBoneRootQuat(hand, rootQuatInv, _qC);
  if (weight < 0.999) {
    _qA.slerp(_qC, 1 - weight).normalize();
  }
  setBoneRootQuat(hand, _qA, rootQuatInv);

  // Flatten all finger chains so knuckles & tips kiss the floor without clipping or floating.
  const floorNormal = _vH;
  for (const chain of fingers) {
    const isThumb = chain.name === "Thumb";
    for (let i = 0; i < 2; i += 1) {
      const b = chain.bones[i];
      const next = chain.bones[i + 1];
      getBoneRootPos(b, rootInv, _vD);
      getBoneRootPos(next, rootInv, _vE);
      _vF.subVectors(_vE, _vD);
      if (_vF.lengthSq() < 1e-8) continue;

      const targetY = isThumb
        ? thumbY
        : chain.name === "Pinky" && i === 1
          ? fingerY + 0.002
          : fingerY;
      floorNormal.copy(_vF);
      // Gentle splay keeps fingers looking natural and load-bearing without crossing.
      const splay = isThumb ? 0.008 * sideSign : 0;
      floorNormal.x += splay;
      floorNormal.y = targetY - _vD.y;
      aimBoneRoot(b, next, floorNormal, rootInv, rootQuatInv, weight);
    }
  }

  // Re-measure actual wrist extension using Middle1 if available.
  if (handMiddle1) {
    getBoneRootPos(foreArm, rootInv, _vD);
    getBoneRootPos(hand, rootInv, _vE);
    getBoneRootPos(handMiddle1, rootInv, _vF);
    _vG.subVectors(_vE, _vD).normalize();
    _vI.subVectors(_vF, _vE).normalize();
    wristExtensionDeg = THREE.MathUtils.radToDeg(
      Math.acos(THREE.MathUtils.clamp(_vG.dot(_vI), -1, 1)),
    );
  }

  return { wristExtensionDeg, clamped };
}
