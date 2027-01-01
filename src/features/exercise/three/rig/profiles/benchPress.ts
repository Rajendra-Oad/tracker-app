import * as THREE from "three";
import type { ArmRig, HumanoidRig, LegRig } from "../boneMap";
import {
  clampSwingTwist,
  getBoneRootPos,
  getBoneRootQuat,
  setBoneRootPos,
  setBoneRootQuat,
  solveTwoBoneIK,
  syncRootSpace,
} from "../solvers";
import type { ProceduralCorrectionProfile, RigDiagnostics } from "./types";

/**
 * Bench press procedural correction profile.
 * Baseline QA showed a +11.5 mm air gap between back/glutes and `flat-bench.glb` (`padTopY = 0.440 m` world).
 * Drops hips cleanly onto the pad, pins both feet flush on Y = 0 via two-bone leg IK,
 * and retracts clavicles gently against the bench for natural pressing stability.
 */
const CFG = {
  hipsDropY: -0.0115,
  scapulaRetractionDeg: 4.5,
};

interface BenchPressState {
  rootMatrix: THREE.Matrix4;
  rootInv: THREE.Matrix4;
  rootQuatInv: THREE.Quaternion;
  hipsPos: THREE.Vector3;
  leftAnkle: THREE.Vector3;
  rightAnkle: THREE.Vector3;
  leftFootQuat: THREE.Quaternion;
  rightFootQuat: THREE.Quaternion;
  leftToeQuat: THREE.Quaternion;
  rightToeQuat: THREE.Quaternion;
  poleDir: THREE.Vector3;
  tmpPos: THREE.Vector3;
  tmpQuat: THREE.Quaternion;
  deltaQuat: THREE.Quaternion;
  axisY: THREE.Vector3;
}

function createState(): BenchPressState {
  return {
    rootMatrix: new THREE.Matrix4(),
    rootInv: new THREE.Matrix4(),
    rootQuatInv: new THREE.Quaternion(),
    hipsPos: new THREE.Vector3(),
    leftAnkle: new THREE.Vector3(),
    rightAnkle: new THREE.Vector3(),
    leftFootQuat: new THREE.Quaternion(),
    rightFootQuat: new THREE.Quaternion(),
    leftToeQuat: new THREE.Quaternion(),
    rightToeQuat: new THREE.Quaternion(),
    poleDir: new THREE.Vector3(),
    tmpPos: new THREE.Vector3(),
    tmpQuat: new THREE.Quaternion(),
    deltaQuat: new THREE.Quaternion(),
    axisY: new THREE.Vector3(0, 1, 0),
  };
}

function pinFoot(
  leg: LegRig,
  ankle: THREE.Vector3,
  footQ: THREE.Quaternion,
  toeQ: THREE.Quaternion,
  s: BenchPressState,
) {
  s.poleDir.set(0.15 * leg.sign, 0.3, 1);
  solveTwoBoneIK(
    leg.upLeg,
    leg.leg,
    leg.foot,
    leg.thighLength,
    leg.shinLength,
    ankle,
    s.poleDir,
    s.rootInv,
    s.rootQuatInv,
    { softRatio: 0.96, maxReachRatio: 0.996, weight: 1 },
  );
  setBoneRootQuat(leg.foot, footQ, s.rootQuatInv);
  if (leg.toeBase) setBoneRootQuat(leg.toeBase, toeQ, s.rootQuatInv);
  getBoneRootPos(leg.foot, s.rootInv, s.tmpPos);
  return s.tmpPos.distanceTo(ankle);
}

export const benchPressProfile: ProceduralCorrectionProfile<BenchPressState> = {
  id: "bench-press",
  createState,
  apply(rig: HumanoidRig, phase, _dt, _snap, s): RigDiagnostics {
    syncRootSpace(rig.root, s.rootMatrix, s.rootInv, s.rootQuatInv);

    getBoneRootPos(rig.leftLeg.foot, s.rootInv, s.leftAnkle);
    getBoneRootQuat(rig.leftLeg.foot, s.rootQuatInv, s.leftFootQuat);
    if (rig.leftLeg.toeBase) getBoneRootQuat(rig.leftLeg.toeBase, s.rootQuatInv, s.leftToeQuat);

    getBoneRootPos(rig.rightLeg.foot, s.rootInv, s.rightAnkle);
    getBoneRootQuat(rig.rightLeg.foot, s.rootQuatInv, s.rightFootQuat);
    if (rig.rightLeg.toeBase) getBoneRootQuat(rig.rightLeg.toeBase, s.rootQuatInv, s.rightToeQuat);

    getBoneRootPos(rig.hips, s.rootInv, s.hipsPos);
    s.hipsPos.y += CFG.hipsDropY;
    setBoneRootPos(rig.hips, s.hipsPos, s.rootMatrix);

    const leftFootTargetErrorM = pinFoot(
      rig.leftLeg,
      s.leftAnkle,
      s.leftFootQuat,
      s.leftToeQuat,
      s,
    );
    const rightFootTargetErrorM = pinFoot(
      rig.rightLeg,
      s.rightAnkle,
      s.rightFootQuat,
      s.rightToeQuat,
      s,
    );

    // Subtle scapular retraction against the flat bench pad.
    const retract = (arm: ArmRig) => {
      getBoneRootQuat(arm.shoulder, s.rootQuatInv, s.tmpQuat);
      s.deltaQuat.setFromAxisAngle(
        s.axisY,
        THREE.MathUtils.degToRad(CFG.scapulaRetractionDeg) * arm.sign,
      );
      s.tmpQuat.premultiply(s.deltaQuat).normalize();
      setBoneRootQuat(arm.shoulder, s.tmpQuat, s.rootQuatInv);
      const rest = rig.rest.get(arm.shoulder);
      if (rest) {
        clampSwingTwist(
          arm.shoulder.quaternion,
          rest.localQuat,
          arm.shoulderChildAxis,
          THREE.MathUtils.degToRad(12),
          THREE.MathUtils.degToRad(-8),
          THREE.MathUtils.degToRad(8),
        );
        arm.shoulder.updateMatrixWorld(true);
      }
    };
    retract(rig.leftArm);
    retract(rig.rightArm);

    return {
      exerciseId: "bench-press",
      phase,
      depth: 0,
      leftElbowBendDeg: 0,
      rightElbowBendDeg: 0,
      leftWristExtDeg: 0,
      rightWristExtDeg: 0,
      leftHandTargetErrorM: 0,
      rightHandTargetErrorM: 0,
      leftFootTargetErrorM,
      rightFootTargetErrorM,
      leftArmClamped: false,
      rightArmClamped: false,
      scapulaProtractionDeg: -CFG.scapulaRetractionDeg,
    };
  },
};
