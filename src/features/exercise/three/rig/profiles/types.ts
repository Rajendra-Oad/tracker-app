import type { HumanoidRig } from "../boneMap";

export interface RigDiagnostics {
  exerciseId: string;
  phase: number;
  depth: number;
  leftElbowBendDeg: number;
  rightElbowBendDeg: number;
  leftWristExtDeg: number;
  rightWristExtDeg: number;
  leftHandTargetErrorM: number;
  rightHandTargetErrorM: number;
  leftFootTargetErrorM: number;
  rightFootTargetErrorM: number;
  leftArmClamped: boolean;
  rightArmClamped: boolean;
  scapulaProtractionDeg: number;
}

export interface ProceduralCorrectionProfile<TState = unknown> {
  id: string;
  /** Allocate any per-instance scratch or damped state once at mount (zero per-frame GC). */
  createState: (rig: HumanoidRig) => TState;
  /**
   * Apply post-mixer procedural correction in character-root metric space.
   * Called strictly AFTER `mixer.update(dt)` in the single shared frame update path.
   * When `snap` is true (initial frame, pause, seek, replay), smoothing jumps deterministically.
   */
  apply: (
    rig: HumanoidRig,
    phase: number,
    dt: number,
    snap: boolean,
    state: TState,
  ) => RigDiagnostics;
}
