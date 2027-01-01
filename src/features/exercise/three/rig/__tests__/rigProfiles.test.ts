import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { EXERCISE_EQUIPMENT, EQUIPMENT_URLS } from "../../equipmentRegistry";
import { createProceduralRigRunner } from "../proceduralLayer";

async function loadMotionModel(clipFile: string) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const body = await loader.parseAsync(
    new Uint8Array(readFileSync("public/models/motions/body.glb")).buffer,
    "",
  );
  const motion = await loader.parseAsync(
    new Uint8Array(readFileSync(`public/models/motions/${clipFile}`)).buffer,
    "",
  );
  return { scene: body.scene, clip: motion.animations[0] };
}

describe("chair-dips flat bench conversion and procedural rig", () => {
  it("uses the flat workout bench (no backrest) rotated sideways and preserves exercise ID", () => {
    const cfg = EXERCISE_EQUIPMENT["chair-dips"];
    expect(cfg).toBeDefined();
    expect(cfg.legacySupport).toBeUndefined();
    expect(cfg.stationary).toHaveLength(1);
    expect(cfg.stationary![0].url).toBe(EQUIPMENT_URLS.flatBench);
    expect(cfg.stationary![0].rotationY).toBeCloseTo(Math.PI / 2, 4);
  });

  it("seats palms firmly on the bench edge and keeps hips clear across the full rep", async () => {
    const { scene, clip } = await loadMotionModel("chair-dips.glb");
    const runner = createProceduralRigRunner(scene, "chair-dips");
    expect(runner).not.toBeNull();
    const mixer = new THREE.AnimationMixer(scene);
    const action = mixer.clipAction(clip);
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.play();

    const tmp = new THREE.Vector3();
    for (const phase of [0, 0.25, 0.5, 0.75, 1]) {
      runner!.restoreBase();
      mixer.setTime(phase * clip.duration);
      const diag = runner!.update(phase, 0, true);
      expect(diag.leftHandTargetErrorM).toBeLessThan(0.015);
      expect(diag.rightHandTargetErrorM).toBeLessThan(0.015);
      expect(diag.leftFootTargetErrorM).toBeLessThan(0.01);
      runner!.rig.hips.getWorldPosition(tmp);
      // Hips center stays cleanly ahead of bench front lip (-0.1724 body-local).
      expect(tmp.z).toBeGreaterThan(-0.08);
    }
  });
});

describe("pull-ups bar grip correction", () => {
  it("keeps both hands locked beneath the pull-up bar across every phase", async () => {
    const { scene, clip } = await loadMotionModel("pull-ups.glb");
    const runner = createProceduralRigRunner(scene, "pull-ups");
    expect(runner).not.toBeNull();
    const mixer = new THREE.AnimationMixer(scene);
    const action = mixer.clipAction(clip);
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.play();

    const lhPos = new THREE.Vector3();
    const lmPos = new THREE.Vector3();
    for (const phase of [0, 0.25, 0.5, 0.75, 1]) {
      runner!.restoreBase();
      mixer.setTime(phase * clip.duration);
      const diag = runner!.update(phase, 0, true);
      expect(diag.leftHandTargetErrorM).toBeLessThan(0.015);
      expect(diag.rightHandTargetErrorM).toBeLessThan(0.015);
      runner!.rig.leftArm.hand.getWorldPosition(lhPos);
      runner!.rig.leftArm.handMiddle1!.getWorldPosition(lmPos);
      // Fingers must stay angled upward over the bar (+Y) rather than twisting sideways.
      expect(lmPos.y).toBeGreaterThan(lhPos.y + 0.08);
    }
  });
});
