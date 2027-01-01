import * as THREE from "three";
import type { ArmRig, HumanoidRig } from "../boneMap";
import { aimBoneRoot, getBoneRootPos, solveTwoBoneIK, syncRootSpace } from "../solvers";
import type { ProceduralCorrectionProfile, RigDiagnostics } from "./types";

/**
 * Table rows procedural correction profile.
 * Legacy table box sits at top Y = 0.944, center Z = -0.09, depth = 0.50 -> front edge Z = -0.340.
 * Baseline close-up showed flat open hands poking straight out past the lip instead of gripping it.
 */
const CFG = {
  edgeY: 0.892,
  edgeZ: -0.34,
  handX: 0.298,
  elbowPoleOut: 0.65,
  elbowPoleDown: -0.1,
  elbowPoleFront: 0.75,
};

interface TableRowsState {
  rootMatrix: THREE.Matrix4;
  rootInv: THREE.Matrix4;
  rootQuatInv: THREE.Quaternion;
  handTarget: THREE.Vector3;
  poleDir: THREE.Vector3;
  tmpPos: THREE.Vector3;
  fingerDir: THREE.Vector3;
}

function createState(): TableRowsState {
  return {
    rootMatrix: new THREE.Matrix4(),
    rootInv: new THREE.Matrix4(),
    rootQuatInv: new THREE.Quaternion(),
    handTarget: new THREE.Vector3(),
    poleDir: new THREE.Vector3(),
    tmpPos: new THREE.Vector3(),
    fingerDir: new THREE.Vector3(),
  };
}

function curlOverEdge(arm: ArmRig, s: TableRowsState) {
  for (const chain of arm.fingers) {
    const isThumb = chain.name === "Thumb";
    for (let i = 0; i < 2; i += 1) {
      const b = chain.bones[i];
      const next = chain.bones[i + 1];
      if (isThumb) {
        s.fingerDir.set(-0.3 * arm.sign, 0.3, 0.9).normalize();
      } else if (i === 0) {
        // Wrap upward over front edge of tabletop.
        s.fingerDir.set(0, 0.92, -0.39).normalize();
      } else {
        // Hook fingertips cleanly over the top surface (+Z inward on table top).
        s.fingerDir.set(0, 0.15, 0.99).normalize();
      }
      aimBoneRoot(b, next, s.fingerDir, s.rootInv, s.rootQuatInv, 1);
    }
  }
}

export const tableRowsProfile: ProceduralCorrectionProfile<TableRowsState> = {
  id: "table-rows",
  createState,
  apply(rig: HumanoidRig, phase, _dt, _snap, s): RigDiagnostics {
    syncRootSpace(rig.root, s.rootMatrix, s.rootInv, s.rootQuatInv);

    const solveArm = (arm: ArmRig) => {
      s.handTarget.set(CFG.handX * arm.sign, CFG.edgeY, CFG.edgeZ);
      s.poleDir.set(CFG.elbowPoleOut * arm.sign, CFG.elbowPoleDown, CFG.elbowPoleFront);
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
        { softRatio: 0.96, maxReachRatio: 0.995, weight: 1 },
      );
      curlOverEdge(arm, s);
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
      exerciseId: "table-rows",
      phase,
      depth: 0,
      leftElbowBendDeg: left.elbowBendDeg,
      rightElbowBendDeg: right.elbowBendDeg,
      leftWristExtDeg: 25,
      rightWristExtDeg: 25,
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
