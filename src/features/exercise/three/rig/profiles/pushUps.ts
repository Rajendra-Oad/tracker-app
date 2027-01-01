import * as THREE from "three";
import type { ArmRig, HumanoidRig, LegRig } from "../boneMap";
import {
  clampSwingTwist,
  dampScalar,
  getBoneRootPos,
  getBoneRootQuat,
  setBoneRootPos,
  setBoneRootQuat,
  solvePalmFloorContact,
  solveTwoBoneIK,
  syncRootSpace,
} from "../solvers";
import type { ProceduralCorrectionProfile, RigDiagnostics } from "./types";

/**
 * Push-up procedural correction configuration (in character-root metres, floor Y = 0).
 *
 * Baseline audit of `push-ups.glb` found:
 *  - Top of rep elbows bent 55.7° (hips too low at Y=0.404 vs arm reach 0.549 m)
 *  - Hand palms rolled ~14° pinky-up (Pinky1 hovering 3.3 cm off floor; heel palm 1.3 cm off floor)
 *  - Fixed scapulae (0° protraction/retraction across the entire rep)
 *  - Forearms angled forward ~41° at bottom instead of stacked over wrists
 *  - Head/chin diving to Y=0.021 m at bottom of rep
 *
 * FocalRig-inspired layered solution (keeps original clip as base pose):
 *  1. Compute normalized rep depth from actual base clip hip height.
 *  2. Pivot hips smoothly upward around the grounded toe contact line (+2.0° at top -> +1.3° at bottom)
 *     so shoulders reach crisp athletic soft lockout (~17°–22° elbow bend) and chest clears the floor.
 *  3. Pin both feet/ankles via two-bone leg IK (0 mm toe drift, soft knees, flat toes).
 *  4. Apply subtle scapular rhythm (protraction at lockout, retraction/depression at bottom).
 *  5. Align neck/head gently into neutral cervical line.
 *  6. Solve two-bone arm IK to fixed, non-sliding floor hand targets directly under the shoulder arc
 *     with 45° elbow-tuck pole vectors.
 *  7. Flatten both palms & all finger chains flush onto Y=0 with clamped wrist extension.
 */
const PUSH_UP_CONFIG = {
  baseTopHipsY: 0.404,
  baseBottomHipsY: 0.21,
  /** Plank upward pitch around toe pivot (degrees). Keeps full body rigid & feet grounded. */
  topLiftDeg: 1.55,
  bottomLiftDeg: 1.25,
  /** Fixed world hand targets (character-root metres). Y matches measured 2.85 cm palm thickness. */
  handTargetX: 0.262,
  handTargetY: 0.0295,
  handTargetZ: 0.388,
  /** Outward finger splay angle on floor (degrees). */
  handTurnOutDeg: 7,
  /** Anatomical wrist extension ceiling (degrees). */
  maxWristExtDeg: 82,
  /** Natural finger bone center height above floor (m). */
  fingerFloorY: 0.014,
  /** Elbow pole direction: ~45° tucked from torso, never flared to 90°. */
  elbowPoleOut: 0.72,
  elbowPoleUp: 0.16,
  elbowPoleBack: -0.68,
  /** Scapular protraction (+) at lockout / retraction (-) at bottom (degrees). */
  scapulaProtractionDeg: 5.0,
  scapulaRetractionDeg: -4.5,
  /** Neutral cervical pitch lift relative to torso (degrees). */
  neckLiftTopDeg: 4.5,
  neckLiftBottomDeg: 8.5,
  /** Damping rate (1/s) during live playback; bypassed on seek/pause/replay. */
  dampLambda: 26,
  /** Soft-extension envelope for crisp non-snapping lockout. */
  armSoftRatio: 0.975,
  armMaxReachRatio: 0.995,
  legSoftRatio: 0.985,
  legMaxReachRatio: 0.998,
};

interface PushUpState {
  smoothLiftDeg: number;
  smoothScapulaDeg: number;
  smoothNeckLiftDeg: number;
  initialized: boolean;
  // Preallocated scratch buffers (zero GC per frame)
  rootMatrix: THREE.Matrix4;
  rootInv: THREE.Matrix4;
  rootQuatInv: THREE.Quaternion;
  toePivot: THREE.Vector3;
  leftAnkleTarget: THREE.Vector3;
  rightAnkleTarget: THREE.Vector3;
  leftFootQuat: THREE.Quaternion;
  rightFootQuat: THREE.Quaternion;
  leftToeQuat: THREE.Quaternion;
  rightToeQuat: THREE.Quaternion;
  hipsPos: THREE.Vector3;
  hipsQuat: THREE.Quaternion;
  liftQuat: THREE.Quaternion;
  offset: THREE.Vector3;
  handTarget: THREE.Vector3;
  poleDir: THREE.Vector3;
  fwdDir: THREE.Vector3;
  tmpPos: THREE.Vector3;
  tmpQuat: THREE.Quaternion;
  deltaQuat: THREE.Quaternion;
  axisX: THREE.Vector3;
  axisY: THREE.Vector3;
}

function createPushUpState(): PushUpState {
  return {
    smoothLiftDeg: PUSH_UP_CONFIG.topLiftDeg,
    smoothScapulaDeg: PUSH_UP_CONFIG.scapulaProtractionDeg,
    smoothNeckLiftDeg: PUSH_UP_CONFIG.neckLiftTopDeg,
    initialized: false,
    rootMatrix: new THREE.Matrix4(),
    rootInv: new THREE.Matrix4(),
    rootQuatInv: new THREE.Quaternion(),
    toePivot: new THREE.Vector3(),
    leftAnkleTarget: new THREE.Vector3(),
    rightAnkleTarget: new THREE.Vector3(),
    leftFootQuat: new THREE.Quaternion(),
    rightFootQuat: new THREE.Quaternion(),
    leftToeQuat: new THREE.Quaternion(),
    rightToeQuat: new THREE.Quaternion(),
    hipsPos: new THREE.Vector3(),
    hipsQuat: new THREE.Quaternion(),
    liftQuat: new THREE.Quaternion(),
    offset: new THREE.Vector3(),
    handTarget: new THREE.Vector3(),
    poleDir: new THREE.Vector3(),
    fwdDir: new THREE.Vector3(),
    tmpPos: new THREE.Vector3(),
    tmpQuat: new THREE.Quaternion(),
    deltaQuat: new THREE.Quaternion(),
    axisX: new THREE.Vector3(1, 0, 0),
    axisY: new THREE.Vector3(0, 1, 0),
  };
}

function captureFootContact(
  leg: LegRig,
  outAnkle: THREE.Vector3,
  outFootQuat: THREE.Quaternion,
  outToeQuat: THREE.Quaternion,
  state: PushUpState,
): void {
  getBoneRootPos(leg.foot, state.rootInv, outAnkle);
  getBoneRootQuat(leg.foot, state.rootQuatInv, outFootQuat);
  if (leg.toeBase) {
    getBoneRootQuat(leg.toeBase, state.rootQuatInv, outToeQuat);
  }
}

function restoreFootContact(
  leg: LegRig,
  ankleTarget: THREE.Vector3,
  footQuat: THREE.Quaternion,
  toeQuat: THREE.Quaternion,
  state: PushUpState,
): number {
  state.poleDir.set(0, -1, 0);
  solveTwoBoneIK(
    leg.upLeg,
    leg.leg,
    leg.foot,
    leg.thighLength,
    leg.shinLength,
    ankleTarget,
    state.poleDir,
    state.rootInv,
    state.rootQuatInv,
    {
      softRatio: PUSH_UP_CONFIG.legSoftRatio,
      maxReachRatio: PUSH_UP_CONFIG.legMaxReachRatio,
      weight: 1,
    },
  );
  setBoneRootQuat(leg.foot, footQuat, state.rootQuatInv);
  if (leg.toeBase) {
    setBoneRootQuat(leg.toeBase, toeQuat, state.rootQuatInv);
  }
  getBoneRootPos(leg.foot, state.rootInv, state.tmpPos);
  return state.tmpPos.distanceTo(ankleTarget);
}

function applyScapularRhythm(
  rig: HumanoidRig,
  arm: ArmRig,
  scapulaDeg: number,
  state: PushUpState,
): void {
  // Subtle rotation around character-root Y axis pushes shoulder forward (+Y*sign -> protraction)
  // at lockout and pinches shoulder blades gently back at the bottom of the rep.
  getBoneRootQuat(arm.shoulder, state.rootQuatInv, state.tmpQuat);
  const angleRad = THREE.MathUtils.degToRad(scapulaDeg) * -arm.sign;
  state.deltaQuat.setFromAxisAngle(state.axisY, angleRad);
  state.tmpQuat.premultiply(state.deltaQuat).normalize();
  setBoneRootQuat(arm.shoulder, state.tmpQuat, state.rootQuatInv);

  // Enforce gentle anatomical clavicle limits relative to rest pose (prevent shrugging/popping).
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
}

export const pushUpsProfile: ProceduralCorrectionProfile<PushUpState> = {
  id: "push-ups",
  createState: createPushUpState,
  apply(rig, phase, dt, snap, state): RigDiagnostics {
    syncRootSpace(rig.root, state.rootMatrix, state.rootInv, state.rootQuatInv);

    // 1. Read base clip hip height and derive normalized rep depth in [0, 1].
    getBoneRootPos(rig.hips, state.rootInv, state.hipsPos);
    getBoneRootQuat(rig.hips, state.rootQuatInv, state.hipsQuat);
    const span = Math.max(0.05, PUSH_UP_CONFIG.baseTopHipsY - PUSH_UP_CONFIG.baseBottomHipsY);
    const depth = THREE.MathUtils.clamp(
      (PUSH_UP_CONFIG.baseTopHipsY - state.hipsPos.y) / span,
      0,
      1,
    );

    // 2. Smoothly interpolate correction targets (instant snap on seek/pause/replay/frame 0).
    const immediate = snap || !state.initialized;
    const targetLiftDeg = THREE.MathUtils.lerp(
      PUSH_UP_CONFIG.topLiftDeg,
      PUSH_UP_CONFIG.bottomLiftDeg,
      depth,
    );
    const targetScapulaDeg = THREE.MathUtils.lerp(
      PUSH_UP_CONFIG.scapulaProtractionDeg,
      PUSH_UP_CONFIG.scapulaRetractionDeg,
      depth,
    );
    const targetNeckLiftDeg = THREE.MathUtils.lerp(
      PUSH_UP_CONFIG.neckLiftTopDeg,
      PUSH_UP_CONFIG.neckLiftBottomDeg,
      depth,
    );
    state.smoothLiftDeg = dampScalar(
      state.smoothLiftDeg,
      targetLiftDeg,
      PUSH_UP_CONFIG.dampLambda,
      dt,
      immediate,
    );
    state.smoothScapulaDeg = dampScalar(
      state.smoothScapulaDeg,
      targetScapulaDeg,
      PUSH_UP_CONFIG.dampLambda,
      dt,
      immediate,
    );
    state.smoothNeckLiftDeg = dampScalar(
      state.smoothNeckLiftDeg,
      targetNeckLiftDeg,
      PUSH_UP_CONFIG.dampLambda,
      dt,
      immediate,
    );
    state.initialized = true;

    // 3. Snapshot grounded foot contacts before elevating the plank.
    captureFootContact(
      rig.leftLeg,
      state.leftAnkleTarget,
      state.leftFootQuat,
      state.leftToeQuat,
      state,
    );
    captureFootContact(
      rig.rightLeg,
      state.rightAnkleTarget,
      state.rightFootQuat,
      state.rightToeQuat,
      state,
    );

    if (rig.leftLeg.toeBase && rig.rightLeg.toeBase) {
      getBoneRootPos(rig.leftLeg.toeBase, state.rootInv, state.toePivot);
      getBoneRootPos(rig.rightLeg.toeBase, state.rootInv, state.tmpPos);
      state.toePivot.add(state.tmpPos).multiplyScalar(0.5);
    } else {
      state.toePivot.copy(state.leftAnkleTarget).add(state.rightAnkleTarget).multiplyScalar(0.5);
    }

    // 4. Rotate entire torso plank gently upward around toe contact line so top reaches soft lockout
    //    and chest/head stay cleanly above the floor at bottom.
    //    In +Y up, +Z forward right-handed space, negative X rotation lifts +Z toward +Y.
    const liftRad = -THREE.MathUtils.degToRad(state.smoothLiftDeg);
    state.liftQuat.setFromAxisAngle(state.axisX, liftRad);
    state.offset.subVectors(state.hipsPos, state.toePivot).applyQuaternion(state.liftQuat);
    state.hipsPos.copy(state.toePivot).add(state.offset);
    state.hipsQuat.premultiply(state.liftQuat).normalize();
    setBoneRootPos(rig.hips, state.hipsPos, state.rootMatrix);
    setBoneRootQuat(rig.hips, state.hipsQuat, state.rootQuatInv);

    // 5. Lock both feet precisely back onto their floor contact anchors (0 mm foot slide/float).
    const leftFootTargetErrorM = restoreFootContact(
      rig.leftLeg,
      state.leftAnkleTarget,
      state.leftFootQuat,
      state.leftToeQuat,
      state,
    );
    const rightFootTargetErrorM = restoreFootContact(
      rig.rightLeg,
      state.rightAnkleTarget,
      state.rightFootQuat,
      state.rightToeQuat,
      state,
    );

    // 6. Gentle neutral cervical spine alignment (eyes look slightly forward of fingertips).
    const neckTotalRad = -THREE.MathUtils.degToRad(state.smoothNeckLiftDeg);
    if (rig.neck) {
      getBoneRootQuat(rig.neck, state.rootQuatInv, state.tmpQuat);
      state.deltaQuat.setFromAxisAngle(state.axisX, neckTotalRad * 0.45);
      state.tmpQuat.premultiply(state.deltaQuat).normalize();
      setBoneRootQuat(rig.neck, state.tmpQuat, state.rootQuatInv);
    }
    if (rig.head) {
      getBoneRootQuat(rig.head, state.rootQuatInv, state.tmpQuat);
      state.deltaQuat.setFromAxisAngle(state.axisX, neckTotalRad * 0.55);
      state.tmpQuat.premultiply(state.deltaQuat).normalize();
      setBoneRootQuat(rig.head, state.tmpQuat, state.rootQuatInv);
    }

    // 7. Apply dynamic scapular protraction/retraction before solving arms.
    applyScapularRhythm(rig, rig.leftArm, state.smoothScapulaDeg, state);
    applyScapularRhythm(rig, rig.rightArm, state.smoothScapulaDeg, state);

    // 8. Two-bone arm IK to fixed, non-sliding floor hand targets + flush palm/finger contact.
    const turnoutRad = THREE.MathUtils.degToRad(PUSH_UP_CONFIG.handTurnOutDeg);
    const solveArmSide = (arm: ArmRig) => {
      state.handTarget.set(
        PUSH_UP_CONFIG.handTargetX * arm.sign,
        PUSH_UP_CONFIG.handTargetY,
        PUSH_UP_CONFIG.handTargetZ,
      );
      state.poleDir.set(
        PUSH_UP_CONFIG.elbowPoleOut * arm.sign,
        PUSH_UP_CONFIG.elbowPoleUp,
        PUSH_UP_CONFIG.elbowPoleBack,
      );
      const ik = solveTwoBoneIK(
        arm.arm,
        arm.foreArm,
        arm.hand,
        arm.upperLength,
        arm.lowerLength,
        state.handTarget,
        state.poleDir,
        state.rootInv,
        state.rootQuatInv,
        {
          softRatio: PUSH_UP_CONFIG.armSoftRatio,
          maxReachRatio: PUSH_UP_CONFIG.armMaxReachRatio,
          weight: 1,
        },
      );

      state.fwdDir.set(Math.sin(turnoutRad) * arm.sign, 0, Math.cos(turnoutRad));
      const palm = solvePalmFloorContact(
        arm.hand,
        arm.foreArm,
        arm.handMiddle1,
        arm.fingers,
        arm.sign,
        state.fwdDir,
        state.rootInv,
        state.rootQuatInv,
        {
          maxWristExtensionDeg: PUSH_UP_CONFIG.maxWristExtDeg,
          fingerBoneFloorY: PUSH_UP_CONFIG.fingerFloorY,
          weight: 1,
        },
      );

      getBoneRootPos(arm.hand, state.rootInv, state.tmpPos);
      const errorM = state.tmpPos.distanceTo(state.handTarget);
      return {
        elbowBendDeg: ik.bendAngleDeg,
        wristExtDeg: palm.wristExtensionDeg,
        errorM,
        clamped: ik.clamped,
      };
    };

    const left = solveArmSide(rig.leftArm);
    const right = solveArmSide(rig.rightArm);

    return {
      exerciseId: "push-ups",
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
      scapulaProtractionDeg: state.smoothScapulaDeg,
    };
  },
};
