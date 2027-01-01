import * as THREE from "three";
import type { HumanoidRig, LegRig } from "../boneMap";
import {
  getBoneRootPos,
  getBoneRootQuat,
  setBoneRootPos,
  setBoneRootQuat,
  solveTwoBoneIK,
  syncRootSpace,
} from "../solvers";
import type { ProceduralCorrectionProfile, RigDiagnostics } from "./types";

/**
 * Shared seated-bench profile for `shoulder-press` and `leg-extensions` using `adjustable-bench.glb`.
 * Baseline QA measured +12.6 mm hip hover above the 0.440 m bench seat surface.
 */
interface SeatedState {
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
  handTarget: THREE.Vector3;
}

function createState(): SeatedState {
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
    handTarget: new THREE.Vector3(),
  };
}

function pinFoot(
  leg: LegRig,
  ankle: THREE.Vector3,
  footQ: THREE.Quaternion,
  toeQ: THREE.Quaternion,
  s: SeatedState,
) {
  s.poleDir.set(0.08 * leg.sign, 0.25, 1);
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

export function createSeatedBenchProfile(
  id: "shoulder-press" | "leg-extensions",
): ProceduralCorrectionProfile<SeatedState> {
  return {
    id,
    createState,
    apply(rig: HumanoidRig, phase, _dt, _snap, s): RigDiagnostics {
      syncRootSpace(rig.root, s.rootMatrix, s.rootInv, s.rootQuatInv);

      const lockFeet = id === "shoulder-press";
      if (lockFeet) {
        getBoneRootPos(rig.leftLeg.foot, s.rootInv, s.leftAnkle);
        getBoneRootQuat(rig.leftLeg.foot, s.rootQuatInv, s.leftFootQuat);
        if (rig.leftLeg.toeBase) getBoneRootQuat(rig.leftLeg.toeBase, s.rootQuatInv, s.leftToeQuat);

        getBoneRootPos(rig.rightLeg.foot, s.rootInv, s.rightAnkle);
        getBoneRootQuat(rig.rightLeg.foot, s.rootQuatInv, s.rightFootQuat);
        if (rig.rightLeg.toeBase)
          getBoneRootQuat(rig.rightLeg.toeBase, s.rootQuatInv, s.rightToeQuat);
      }

      // Seat pelvis solidly on adjustable bench cushion (closes +12.6 mm float).
      getBoneRootPos(rig.hips, s.rootInv, s.hipsPos);
      s.hipsPos.y -= 0.0115;
      setBoneRootPos(rig.hips, s.hipsPos, s.rootMatrix);

      let lFootErr = 0;
      let rFootErr = 0;
      if (lockFeet) {
        lFootErr = pinFoot(rig.leftLeg, s.leftAnkle, s.leftFootQuat, s.leftToeQuat, s);
        rFootErr = pinFoot(rig.rightLeg, s.rightAnkle, s.rightFootQuat, s.rightToeQuat, s);
      }

      // On leg-extensions, keep hands slightly outside/above the seat side edges (avoid clipping).
      if (id === "leg-extensions") {
        for (const arm of [rig.leftArm, rig.rightArm]) {
          getBoneRootPos(arm.hand, s.rootInv, s.handTarget);
          s.handTarget.x = Math.sign(arm.sign) * Math.max(Math.abs(s.handTarget.x), 0.255);
          s.handTarget.y = Math.max(s.handTarget.y, 0.435);
          s.poleDir.set(0.65 * arm.sign, -0.2, -0.72);
          solveTwoBoneIK(
            arm.arm,
            arm.foreArm,
            arm.hand,
            arm.upperLength,
            arm.lowerLength,
            s.handTarget,
            s.poleDir,
            s.rootInv,
            s.rootQuatInv,
            { softRatio: 0.96, maxReachRatio: 0.996, weight: 1 },
          );
        }
      }

      return {
        exerciseId: id,
        phase,
        depth: 0,
        leftElbowBendDeg: 0,
        rightElbowBendDeg: 0,
        leftWristExtDeg: 0,
        rightWristExtDeg: 0,
        leftHandTargetErrorM: 0,
        rightHandTargetErrorM: 0,
        leftFootTargetErrorM: lFootErr,
        rightFootTargetErrorM: rFootErr,
        leftArmClamped: false,
        rightArmClamped: false,
        scapulaProtractionDeg: 0,
      };
    },
  };
}

export const shoulderPressProfile = createSeatedBenchProfile("shoulder-press");
export const legExtensionsProfile = createSeatedBenchProfile("leg-extensions");
