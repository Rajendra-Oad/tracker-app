import type * as THREE from "three";
import { buildHumanoidRig, type HumanoidRig } from "./boneMap";
import { benchPressProfile } from "./profiles/benchPress";
import { chairDipsProfile } from "./profiles/chairDips";
import { plankProfile } from "./profiles/plank";
import { pullUpsProfile } from "./profiles/pullUps";
import { pushUpsProfile } from "./profiles/pushUps";
import { legExtensionsProfile, shoulderPressProfile } from "./profiles/seatedBench";
import { tableRowsProfile } from "./profiles/tableRows";
import type { ProceduralCorrectionProfile, RigDiagnostics } from "./profiles/types";

/**
 * Registry of verified exercise procedural correction profiles.
 * Layered strictly post-mixer in the single shared frame update path.
 */
const PROFILES: Record<string, ProceduralCorrectionProfile<never>> = {
  "push-ups": pushUpsProfile as unknown as ProceduralCorrectionProfile<never>,
  "chair-dips": chairDipsProfile as unknown as ProceduralCorrectionProfile<never>,
  "bench-press": benchPressProfile as unknown as ProceduralCorrectionProfile<never>,
  "pull-ups": pullUpsProfile as unknown as ProceduralCorrectionProfile<never>,
  "table-rows": tableRowsProfile as unknown as ProceduralCorrectionProfile<never>,
  "shoulder-press": shoulderPressProfile as unknown as ProceduralCorrectionProfile<never>,
  "leg-extensions": legExtensionsProfile as unknown as ProceduralCorrectionProfile<never>,
  plank: plankProfile as unknown as ProceduralCorrectionProfile<never>,
};

export function hasProceduralProfile(exerciseId?: string | null): boolean {
  return Boolean(exerciseId && Object.hasOwn(PROFILES, exerciseId));
}

export interface ProceduralRigRunner {
  exerciseId: string;
  rig: HumanoidRig;
  /** Latest solver telemetry (written without React state updates). */
  diagnostics: RigDiagnostics | null;
  /** Restores the exact post-mixer base pose before the next mixer update or re-evaluation. */
  restoreBase: () => void;
  /** Snapshots the post-mixer pose of all rig bones (called right after `mixer.update`). */
  captureBase: () => void;
  /** Run immediately after `mixer.update(delta)` in the single shared frame loop. */
  update: (phase: number, dt: number, snap?: boolean) => RigDiagnostics;
}

export function createProceduralRigRunner(
  sceneRoot: THREE.Object3D,
  exerciseId?: string | null,
): ProceduralRigRunner | null {
  if (!exerciseId || !Object.hasOwn(PROFILES, exerciseId)) return null;
  const profile = PROFILES[exerciseId];
  const rig = buildHumanoidRig(sceneRoot);
  if (!rig) return null;
  const state = profile.createState(rig);
  const bones = rig.bones;
  const basePos = bones.map((b) => b.position.clone());
  const baseQuat = bones.map((b) => b.quaternion.clone());
  let hasBase = false;

  const captureBase = () => {
    for (let i = 0; i < bones.length; i += 1) {
      basePos[i].copy(bones[i].position);
      baseQuat[i].copy(bones[i].quaternion);
    }
    hasBase = true;
  };

  const restoreBase = () => {
    if (!hasBase) return;
    for (let i = 0; i < bones.length; i += 1) {
      bones[i].position.copy(basePos[i]);
      bones[i].quaternion.copy(baseQuat[i]);
    }
    rig.root.updateMatrixWorld(true);
  };

  const runner: ProceduralRigRunner = {
    exerciseId,
    rig,
    diagnostics: null,
    restoreBase,
    captureBase,
    update(phase: number, dt: number, snap = false) {
      // Note: caller must invoke `restoreBase()` before `mixer.update()` so non-tracked
      // bones never accumulate procedural deltas across frames.
      captureBase();
      const diag = profile.apply(rig, phase, dt, snap, state);
      runner.diagnostics = diag;
      if (import.meta.env.DEV || import.meta.env.MODE === "qa") {
        sceneRoot.userData._rigDiagnostics = diag;
      }
      return diag;
    },
  };
  return runner;
}

export type { RigDiagnostics, ProceduralCorrectionProfile };
