import * as THREE from "three";
import type { ArmRig, HumanoidRig } from "../boneMap";
import {
  aimBoneRoot,
  getBoneRootPos,
  setBoneRootPos,
  setBoneRootQuat,
  solveTwoBoneIK,
  syncRootSpace,
} from "../solvers";
import type { ProceduralCorrectionProfile, RigDiagnostics } from "./types";

/**
 * Pull-ups procedural correction profile.
 *
 * Baseline QA (`phases/pull-ups.png` + `closeups/pull-ups.png`) discovered a critical defect:
 * at 25%, 50%, and 75%, both wrists twisted flat sideways and detached below the overhead bar
 * (`y = 2.224, z = -0.035` body-local) while the bar visually intersected the throat/chin.
 *
 * Fix:
 *   - Keep hips slightly lower at peak pull and slightly back (`-Z`) so the chin clears above/behind
 *     the bar cleanly without clipping the face/neck.
 *   - Lock both wrists directly beneath the bar via two-bone arm IK.
 *   - Lock overhand grip orientation (knuckles up, palms facing forward over the bar) across ALL phases.
 *   - Curl all 4 fingers + thumb tightly around the bar shaft.
 */
const CFG = {
  barY: 2.224,
  barZ: -0.035,
  gripX: 0.316,
  /** Wrist sits just below bar center so knuckles wrap straight over the bar top. */
  wristBelowBar: 0.095,
  elbowPoleOut: 0.92,
  elbowPoleDown: -0.22,
  elbowPoleBack: -0.32,
  peakPullHipsDropY: -0.055,
  peakPullHipsBackZ: -0.03,
};

interface PullUpsState {
  rootMatrix: THREE.Matrix4;
  rootInv: THREE.Matrix4;
  rootQuatInv: THREE.Quaternion;
  hipsPos: THREE.Vector3;
  handTarget: THREE.Vector3;
  poleDir: THREE.Vector3;
  tmpPos: THREE.Vector3;
  gripQuat: THREE.Quaternion;
  basisMat: THREE.Matrix4;
  axisX: THREE.Vector3;
  axisY: THREE.Vector3;
  axisZ: THREE.Vector3;
  fingerDir: THREE.Vector3;
}

function createState(): PullUpsState {
  return {
    rootMatrix: new THREE.Matrix4(),
    rootInv: new THREE.Matrix4(),
    rootQuatInv: new THREE.Quaternion(),
    hipsPos: new THREE.Vector3(),
    handTarget: new THREE.Vector3(),
    poleDir: new THREE.Vector3(),
    tmpPos: new THREE.Vector3(),
    gripQuat: new THREE.Quaternion(),
    basisMat: new THREE.Matrix4(),
    axisX: new THREE.Vector3(),
    axisY: new THREE.Vector3(),
    axisZ: new THREE.Vector3(),
    fingerDir: new THREE.Vector3(),
  };
}

function lockOverhandGrip(arm: ArmRig, s: PullUpsState) {
  // Overhand grip facing +Z (bar runs along X):
  //   local +Y (fingers base) points straight up toward the bar top (+Y slightly forward +Z).
  //   local +Z (palm) faces forward/down over the bar.
  s.axisY.set(0.04 * arm.sign, 0.96, 0.28).normalize();
  s.axisZ.set(0, -0.28, 0.96).normalize();
  s.axisX.crossVectors(s.axisY, s.axisZ).normalize();
  s.axisY.crossVectors(s.axisZ, s.axisX).normalize();
  s.basisMat.makeBasis(s.axisX, s.axisY, s.axisZ);
  s.gripQuat.setFromRotationMatrix(s.basisMat).normalize();
  setBoneRootQuat(arm.hand, s.gripQuat, s.rootQuatInv);

  // Curl fingers tightly over the top of the bar and down the front face.
  for (const chain of arm.fingers) {
    const isThumb = chain.name === "Thumb";
    for (let i = 0; i < 2; i += 1) {
      const b = chain.bones[i];
      const next = chain.bones[i + 1];
      if (isThumb) {
        s.fingerDir.set(-0.35 * arm.sign, 0.45, 0.82).normalize();
      } else if (i === 0) {
        // Proximal phalanx hooks over top of bar (+Z forward, slightly up).
        s.fingerDir.set(0, 0.22, 0.975).normalize();
      } else {
        // Middle phalanx curls firmly down front of bar (-Y, slightly back -Z toward palm).
        s.fingerDir.set(0, -0.88, -0.47).normalize();
      }
      aimBoneRoot(b, next, s.fingerDir, s.rootInv, s.rootQuatInv, 1);
    }
  }
}

export const pullUpsProfile: ProceduralCorrectionProfile<PullUpsState> = {
  id: "pull-ups",
  createState,
  apply(rig: HumanoidRig, phase, _dt, _snap, s): RigDiagnostics {
    syncRootSpace(rig.root, s.rootMatrix, s.rootInv, s.rootQuatInv);

    getBoneRootPos(rig.hips, s.rootInv, s.hipsPos);
    const pullAmt = THREE.MathUtils.clamp((s.hipsPos.y - 1.14) / (1.617 - 1.14), 0, 1);
    // Keep chin cleanly above/behind the bar at peak pull so the bar never clips the neck.
    s.hipsPos.y += CFG.peakPullHipsDropY * pullAmt;
    s.hipsPos.z += CFG.peakPullHipsBackZ * pullAmt;
    setBoneRootPos(rig.hips, s.hipsPos, s.rootMatrix);

    const solveArm = (arm: ArmRig) => {
      s.handTarget.set(CFG.gripX * arm.sign, CFG.barY - CFG.wristBelowBar, CFG.barZ);
      s.poleDir.set(CFG.elbowPoleOut * arm.sign, CFG.elbowPoleDown, CFG.elbowPoleBack);
      const ik = solveTwoBoneIK(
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
      lockOverhandGrip(arm, s);
      getBoneRootPos(arm.hand, s.rootInv, s.tmpPos);
      return {
        elbowBendDeg: ik.bendAngleDeg,
        errorM: s.tmpPos.distanceTo(s.handTarget),
        clamped: ik.clamped,
      };
    };

    const left = solveArm(rig.leftArm);
    const right = solveArm(rig.rightArm);

    return {
      exerciseId: "pull-ups",
      phase,
      depth: pullAmt,
      leftElbowBendDeg: left.elbowBendDeg,
      rightElbowBendDeg: right.elbowBendDeg,
      leftWristExtDeg: 18,
      rightWristExtDeg: 18,
      leftHandTargetErrorM: left.errorM,
      rightHandTargetErrorM: right.errorM,
      leftFootTargetErrorM: 0,
      rightFootTargetErrorM: 0,
      leftArmClamped: left.clamped,
      rightArmClamped: right.clamped,
      scapulaProtractionDeg: 0,
    };
  },
};
