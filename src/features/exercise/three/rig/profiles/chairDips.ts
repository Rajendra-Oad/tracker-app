import * as THREE from "three";
import type { ArmRig, HumanoidRig, LegRig } from "../boneMap";
import {
  aimBoneRoot,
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
 * Chair dips (bench dips) procedural correction profile — character-root metres (floor Y = 0).
 *
 * Paired with `flat-bench.glb` (no backrest), rotated 90 deg (`rotationY = PI/2`) at
 * `offset = [0, 0, -0.311]`, `clipCenter = 0.2775`, `bodyScale = 1.1`:
 *   - Bench pad top:   Y_world = -0.3000 m  ->  Y_body = 0.4000 m
 *   - Bench front lip: Z_world = -0.4949 m  ->  Z_body = -0.1724 m
 *   - Bench width:     1.22 m (X in [-0.61, +0.61] m world)
 *
 * Baseline audit defects fixed:
 *   1. Replaced legacy grey chair-with-backrest with the proper flat workout bench (unobstructed rear view).
 *   2. Lowered hips/hands to match the real 0.44 m bench height (was floating +76 to +123 mm above bench).
 *   3. Shifted hips slightly forward so glutes/lower back maintain crisp clearance past the front edge.
 *   4. Planted palm heels flat on the pad and curled fingers smoothly down over the front lip.
 *   5. Locked both feet flat on Y = 0 via two-bone leg IK and depressed shoulders to prevent shrugging.
 */
const CFG = {
  benchTopY: 0.4,
  benchFrontZ: -0.1724,
  palmThickness: 0.0285,
  hipsDropY: -0.115,
  hipsForwardZ: 0.022,
  handX: 0.266,
  handBackFromLip: 0.036,
  elbowPoleOut: 0.22,
  elbowPoleBack: -0.97,
  scapulaDepressionDeg: 4,
};

interface ChairDipsState {
  rootMatrix: THREE.Matrix4;
  rootInv: THREE.Matrix4;
  rootQuatInv: THREE.Quaternion;
  hipsPos: THREE.Vector3;
  handTarget: THREE.Vector3;
  poleDir: THREE.Vector3;
  tmpPos: THREE.Vector3;
  tmpQuat: THREE.Quaternion;
  leftAnkle: THREE.Vector3;
  rightAnkle: THREE.Vector3;
  leftFootQuat: THREE.Quaternion;
  rightFootQuat: THREE.Quaternion;
  leftToeQuat: THREE.Quaternion;
  rightToeQuat: THREE.Quaternion;
  basisMat: THREE.Matrix4;
  axisX: THREE.Vector3;
  axisY: THREE.Vector3;
  axisZ: THREE.Vector3;
  deltaQuat: THREE.Quaternion;
  fingerDir: THREE.Vector3;
}

function createState(): ChairDipsState {
  return {
    rootMatrix: new THREE.Matrix4(),
    rootInv: new THREE.Matrix4(),
    rootQuatInv: new THREE.Quaternion(),
    hipsPos: new THREE.Vector3(),
    handTarget: new THREE.Vector3(),
    poleDir: new THREE.Vector3(),
    tmpPos: new THREE.Vector3(),
    tmpQuat: new THREE.Quaternion(),
    leftAnkle: new THREE.Vector3(),
    rightAnkle: new THREE.Vector3(),
    leftFootQuat: new THREE.Quaternion(),
    rightFootQuat: new THREE.Quaternion(),
    leftToeQuat: new THREE.Quaternion(),
    rightToeQuat: new THREE.Quaternion(),
    basisMat: new THREE.Matrix4(),
    axisX: new THREE.Vector3(),
    axisY: new THREE.Vector3(),
    axisZ: new THREE.Vector3(),
    deltaQuat: new THREE.Quaternion(),
    fingerDir: new THREE.Vector3(),
  };
}

function captureFoot(
  leg: LegRig,
  ankle: THREE.Vector3,
  footQ: THREE.Quaternion,
  toeQ: THREE.Quaternion,
  s: ChairDipsState,
) {
  getBoneRootPos(leg.foot, s.rootInv, ankle);
  getBoneRootQuat(leg.foot, s.rootQuatInv, footQ);
  if (leg.toeBase) getBoneRootQuat(leg.toeBase, s.rootQuatInv, toeQ);
}

function restoreFoot(
  leg: LegRig,
  ankle: THREE.Vector3,
  footQ: THREE.Quaternion,
  toeQ: THREE.Quaternion,
  s: ChairDipsState,
) {
  s.poleDir.set(0.08 * leg.sign, 0, 1);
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

function solveBenchEdgeHand(arm: ArmRig, s: ChairDipsState): { wristExtDeg: number } {
  // Palm sits flat on bench pad (+Z palm down = -Y), fingers extend straight forward over front lip.
  s.axisY.set(0.05 * arm.sign, 0, 1).normalize();
  s.axisZ.set(0, -1, 0);
  s.axisX.crossVectors(s.axisY, s.axisZ).normalize();
  s.axisY.crossVectors(s.axisZ, s.axisX).normalize();
  s.basisMat.makeBasis(s.axisX, s.axisY, s.axisZ);
  s.tmpQuat.setFromRotationMatrix(s.basisMat).normalize();
  setBoneRootQuat(arm.hand, s.tmpQuat, s.rootQuatInv);

  // Fingers extend flat across the front pad and wrap gently down over the front lip.
  for (const chain of arm.fingers) {
    const isThumb = chain.name === "Thumb";
    for (let i = 0; i < 2; i += 1) {
      const b = chain.bones[i];
      const next = chain.bones[i + 1];
      getBoneRootPos(b, s.rootInv, s.tmpPos);
      const pastLip = s.tmpPos.z > CFG.benchFrontZ - 0.015;
      if (isThumb) {
        s.fingerDir.set(-0.35 * arm.sign, -0.08, 0.93).normalize();
      } else if (i === 0 && !pastLip) {
        s.fingerDir.set(0.03 * arm.sign, -0.04, 0.998).normalize();
      } else {
        // Wrap smoothly downward over the upholstered front edge without penetrating inside.
        s.fingerDir
          .set(0.02 * arm.sign, i === 0 ? -0.36 : -0.82, i === 0 ? 0.93 : 0.57)
          .normalize();
      }
      aimBoneRoot(b, next, s.fingerDir, s.rootInv, s.rootQuatInv, 1);
    }
  }

  // Measure resulting wrist extension angle relative to forearm.
  getBoneRootPos(arm.foreArm, s.rootInv, s.tmpPos);
  const fPos = s.tmpPos.clone();
  getBoneRootPos(arm.hand, s.rootInv, s.tmpPos);
  const hPos = s.tmpPos.clone();
  const vFore = hPos.sub(fPos).normalize();
  const wristExtDeg = THREE.MathUtils.radToDeg(
    Math.acos(THREE.MathUtils.clamp(vFore.dot(s.axisY), -1, 1)),
  );
  return { wristExtDeg };
}

export const chairDipsProfile: ProceduralCorrectionProfile<ChairDipsState> = {
  id: "chair-dips",
  createState,
  apply(rig: HumanoidRig, phase, _dt, _snap, s): RigDiagnostics {
    syncRootSpace(rig.root, s.rootMatrix, s.rootInv, s.rootQuatInv);

    // 1. Preserve exact floor foot anchors before adjusting hips.
    captureFoot(rig.leftLeg, s.leftAnkle, s.leftFootQuat, s.leftToeQuat, s);
    captureFoot(rig.rightLeg, s.rightAnkle, s.rightFootQuat, s.rightToeQuat, s);

    // 2. Seat hips cleanly to the real 0.44 m bench height and keep glutes clear of front lip.
    getBoneRootPos(rig.hips, s.rootInv, s.hipsPos);
    const depth = THREE.MathUtils.clamp((0.574 - s.hipsPos.y) / (0.574 - 0.417), 0, 1);
    s.hipsPos.y += CFG.hipsDropY;
    s.hipsPos.z += CFG.hipsForwardZ;
    setBoneRootPos(rig.hips, s.hipsPos, s.rootMatrix);

    // 3. Re-anchor both feet flush on floor (Y = 0) via two-bone leg IK.
    const leftFootTargetErrorM = restoreFoot(
      rig.leftLeg,
      s.leftAnkle,
      s.leftFootQuat,
      s.leftToeQuat,
      s,
    );
    const rightFootTargetErrorM = restoreFoot(
      rig.rightLeg,
      s.rightAnkle,
      s.rightFootQuat,
      s.rightToeQuat,
      s,
    );

    // 4. Gently depress clavicles (prevent shrugging shoulders toward ears during the dip).
    const applyShoulderPack = (arm: ArmRig) => {
      getBoneRootQuat(arm.shoulder, s.rootQuatInv, s.tmpQuat);
      s.axisZ.set(0, 0, 1);
      const rad = THREE.MathUtils.degToRad(CFG.scapulaDepressionDeg) * arm.sign;
      s.deltaQuat.setFromAxisAngle(s.axisZ, rad);
      s.tmpQuat.premultiply(s.deltaQuat).normalize();
      setBoneRootQuat(arm.shoulder, s.tmpQuat, s.rootQuatInv);
      const restData = rig.rest.get(arm.shoulder);
      if (restData) {
        clampSwingTwist(
          arm.shoulder.quaternion,
          restData.localQuat,
          arm.shoulderChildAxis,
          THREE.MathUtils.degToRad(14),
          THREE.MathUtils.degToRad(-8),
          THREE.MathUtils.degToRad(8),
        );
        arm.shoulder.updateMatrixWorld(true);
      }
    };
    applyShoulderPack(rig.leftArm);
    applyShoulderPack(rig.rightArm);

    // 5. Two-bone arm IK firmly seating both palms on the flat bench front edge.
    const solveArm = (arm: ArmRig) => {
      s.handTarget.set(
        CFG.handX * arm.sign,
        CFG.benchTopY + CFG.palmThickness,
        CFG.benchFrontZ - CFG.handBackFromLip,
      );
      s.poleDir.set(CFG.elbowPoleOut * arm.sign, 0, CFG.elbowPoleBack);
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
        { softRatio: 0.96, maxReachRatio: 0.994, weight: 1 },
      );
      const hand = solveBenchEdgeHand(arm, s);
      getBoneRootPos(arm.hand, s.rootInv, s.tmpPos);
      return {
        elbowBendDeg: ik.bendAngleDeg,
        wristExtDeg: hand.wristExtDeg,
        errorM: s.tmpPos.distanceTo(s.handTarget),
        clamped: ik.clamped,
      };
    };
    const left = solveArm(rig.leftArm);
    const right = solveArm(rig.rightArm);

    return {
      exerciseId: "chair-dips",
      phase,
      depth,
      leftElbowBendDeg: left.elbowBendDeg,
      rightElbowBendDeg: right.elbowBendDeg,
      leftWristExtDeg: left.wristExtDeg,
      rightWristExtDeg: right.wristExtDeg,
      leftHandTargetErrorM: left.errorM,
      rightHandTargetErrorM: right.errorM,
      leftFootTargetErrorM,
      rightFootTargetErrorM,
      leftArmClamped: left.clamped,
      rightArmClamped: right.clamped,
      scapulaProtractionDeg: -CFG.scapulaDepressionDeg,
    };
  },
};
