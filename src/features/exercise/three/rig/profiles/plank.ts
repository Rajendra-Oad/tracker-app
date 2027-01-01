import * as THREE from "three";
import type { HumanoidRig } from "../boneMap";
import { getBoneRootPos, setBoneRootPos, syncRootSpace } from "../solvers";
import type { ProceduralCorrectionProfile, RigDiagnostics } from "./types";

/**
 * Grounding correction for `v2/plank.glb`.
 * Baseline QA measured toes floating 10.6 mm above Y = 0; lowers root subtly so both toes
 * and forearms sit flush on the floor without penetrating below Y = 0.
 */
interface PlankState {
  rootMatrix: THREE.Matrix4;
  rootInv: THREE.Matrix4;
  rootQuatInv: THREE.Quaternion;
  hipsPos: THREE.Vector3;
}

export const plankProfile: ProceduralCorrectionProfile<PlankState> = {
  id: "plank",
  createState: () => ({
    rootMatrix: new THREE.Matrix4(),
    rootInv: new THREE.Matrix4(),
    rootQuatInv: new THREE.Quaternion(),
    hipsPos: new THREE.Vector3(),
  }),
  apply(rig: HumanoidRig, phase, _dt, _snap, s): RigDiagnostics {
    syncRootSpace(rig.root, s.rootMatrix, s.rootInv, s.rootQuatInv);
    getBoneRootPos(rig.hips, s.rootInv, s.hipsPos);
    s.hipsPos.y -= 0.008;
    setBoneRootPos(rig.hips, s.hipsPos, s.rootMatrix);
    return {
      exerciseId: "plank",
      phase,
      depth: 0,
      leftElbowBendDeg: 90,
      rightElbowBendDeg: 90,
      leftWristExtDeg: 0,
      rightWristExtDeg: 0,
      leftHandTargetErrorM: 0,
      rightHandTargetErrorM: 0,
      leftFootTargetErrorM: 0,
      rightFootTargetErrorM: 0,
      leftArmClamped: false,
      rightArmClamped: false,
      scapulaProtractionDeg: 0,
    };
  },
};
