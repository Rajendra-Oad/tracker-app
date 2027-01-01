import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { buildHumanoidRig } from "../boneMap";
import { createProceduralRigRunner, hasProceduralProfile } from "../proceduralLayer";
import { clampSwingTwist, softClampReach, solveTwoBoneIK } from "../solvers";

async function loadMotionModel(clipFile: string) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const bodyBuf = readFileSync("public/models/motions/body.glb");
  const clipBuf = readFileSync(`public/models/motions/${clipFile}`);
  const body = await loader.parseAsync(new Uint8Array(bodyBuf).buffer, "");
  const motion = await loader.parseAsync(new Uint8Array(clipBuf).buffer, "");
  return { scene: body.scene, clip: motion.animations[0] };
}

function makeVertexSampler(mesh: THREE.SkinnedMesh, bones: THREE.Bone[]) {
  const attrs = mesh.geometry.attributes;
  const count = attrs.position.count;
  const pts = new Float32Array(count * 3);
  const idx = new Uint16Array(count * 4);
  const wts = new Float32Array(count * 4);
  const tmp = new THREE.Vector3();
  const groupVerts: Record<string, number[]> = {};
  for (let i = 0; i < count; i += 1) {
    tmp
      .fromBufferAttribute(attrs.position, i)
      .applyMatrix4(mesh.bindMatrix)
      .toArray(pts, i * 3);
    for (let k = 0; k < 4; k += 1) {
      const bi = attrs.skinIndex.getComponent(i, k);
      idx[i * 4 + k] = bi * 16;
      wts[i * 4 + k] = attrs.skinWeight.getComponent(i, k);
    }
    const name = bones[idx[i * 4] / 16].name.replace("mixamorig", "");
    (groupVerts[name] ??= []).push(i);
  }
  return (names: string[], skeletonMatrices: Float32Array) => {
    let minY = Infinity;
    for (const name of names) {
      const list = groupVerts[name];
      if (!list) continue;
      for (const i of list) {
        const x = pts[i * 3];
        const y = pts[i * 3 + 1];
        const z = pts[i * 3 + 2];
        let Y = 0;
        for (let j = i * 4; j < i * 4 + 4; j += 1) {
          const w = wts[j];
          if (!w) continue;
          const n = idx[j];
          Y +=
            w *
            (skeletonMatrices[n + 1] * x +
              skeletonMatrices[n + 5] * y +
              skeletonMatrices[n + 9] * z +
              skeletonMatrices[n + 13]);
        }
        if (Y < minY) minY = Y;
      }
    }
    return minY;
  };
}

describe("procedural rig solvers", () => {
  it("soft-clamps reach without stretching beyond limb length", () => {
    const l1 = 0.3;
    const l2 = 0.25;
    const sum = l1 + l2;
    const far = softClampReach(sum * 1.4, l1, l2, 0.94, 0.992);
    expect(far.clamped).toBe(true);
    expect(far.dist).toBeLessThanOrEqual(sum * 0.992 + 1e-6);

    const inside = softClampReach(0.4, l1, l2, 0.94, 0.992);
    expect(inside.clamped).toBe(false);
    expect(inside.dist).toBeCloseTo(0.4, 6);
  });

  it("clamps joint swing and twist angles within anatomical limits", () => {
    const rest = new THREE.Quaternion();
    const axis = new THREE.Vector3(0, 1, 0);
    const extreme = new THREE.Quaternion().setFromEuler(new THREE.Euler(1.4, 1.2, 0));
    const didClamp = clampSwingTwist(
      extreme,
      rest,
      axis,
      THREE.MathUtils.degToRad(30),
      THREE.MathUtils.degToRad(-20),
      THREE.MathUtils.degToRad(20),
    );
    expect(didClamp).toBe(true);
    const angle = 2 * Math.acos(Math.min(1, Math.abs(extreme.w)));
    expect(THREE.MathUtils.radToDeg(angle)).toBeLessThanOrEqual(38);
  });

  it("registers verified procedural correction profiles cleanly", () => {
    expect(hasProceduralProfile("push-ups")).toBe(true);
    expect(hasProceduralProfile("chair-dips")).toBe(true);
    expect(hasProceduralProfile("bench-press")).toBe(true);
    expect(hasProceduralProfile("pull-ups")).toBe(true);
    expect(hasProceduralProfile("table-rows")).toBe(true);
    expect(hasProceduralProfile("shoulder-press")).toBe(true);
    expect(hasProceduralProfile("leg-extensions")).toBe(true);
    expect(hasProceduralProfile("plank")).toBe(true);
    expect(hasProceduralProfile("squats")).toBe(false);
    expect(hasProceduralProfile("bicep-curls")).toBe(false);
  });
});

describe("push-ups procedural correction layer", () => {
  it("maintains grounded hands/feet, crisp lockout, clamped wrists, and deterministic seek/pause/replay", async () => {
    const { scene, clip } = await loadMotionModel("push-ups.glb");
    const mesh = scene.getObjectByProperty("isSkinnedMesh", true) as THREE.SkinnedMesh;
    const bones = mesh.skeleton.bones;
    const sampleMinY = makeVertexSampler(mesh, bones);

    const rig = buildHumanoidRig(scene);
    expect(rig).not.toBeNull();
    const runner = createProceduralRigRunner(scene, "push-ups");
    expect(runner).not.toBeNull();

    const mixer = new THREE.AnimationMixer(scene);
    const action = mixer.clipAction(clip);
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.play();

    const frames = Math.round(clip.duration * 30);
    const leftHandPositions: THREE.Vector3[] = [];
    const leftToePositions: THREE.Vector3[] = [];
    const armLenL = rig!.leftArm.upperLength + rig!.leftArm.lowerLength;
    const tmpA = new THREE.Vector3();
    const tmpB = new THREE.Vector3();
    const tmpC = new THREE.Vector3();

    let topElbowDeg = 0;
    let bottomElbowDeg = 0;
    let maxWristDeg = 0;
    let maxHandSlideM = 0;
    let maxToeSlideM = 0;
    let minPalmY = Infinity;
    let maxPalmY = -Infinity;
    let minPinkyY = Infinity;
    let maxPinkyY = -Infinity;
    let minToeY = Infinity;
    let minChestY = Infinity;
    let minHeadY = Infinity;
    let maxElbowFlareDeg = 0;

    for (let f = 0; f <= frames; f += 1) {
      const phase = f / frames;
      runner!.restoreBase();
      mixer.setTime(Math.min(phase * clip.duration, clip.duration));
      const diag = runner!.update(phase, 1 / 30, f === 0);
      scene.updateMatrixWorld(true);
      mesh.skeleton.update();
      const m = mesh.skeleton.boneMatrices!;

      // Verify bone segment lengths never distort (no stretching).
      rig!.leftArm.arm.getWorldPosition(tmpA);
      rig!.leftArm.foreArm.getWorldPosition(tmpB);
      rig!.leftArm.hand.getWorldPosition(tmpC);
      expect(tmpA.distanceTo(tmpB) + tmpB.distanceTo(tmpC)).toBeCloseTo(armLenL, 3);

      leftHandPositions.push(tmpC.clone());
      if (rig!.leftLeg.toeBase) {
        rig!.leftLeg.toeBase.getWorldPosition(tmpA);
        leftToePositions.push(tmpA.clone());
      }

      if (f === 0) topElbowDeg = diag.leftElbowBendDeg;
      if (f === Math.round(frames / 2)) bottomElbowDeg = diag.leftElbowBendDeg;
      maxWristDeg = Math.max(maxWristDeg, diag.leftWristExtDeg, diag.rightWristExtDeg);

      // Horizontal elbow flare angle measured near bottom of rep (textbook ~35–50° tuck).
      if (diag.depth > 0.7) {
        rig!.leftArm.arm.getWorldPosition(tmpA);
        rig!.leftArm.foreArm.getWorldPosition(tmpB);
        rig!.leftLeg.upLeg.getWorldPosition(tmpC);
        const upperDir = tmpB.clone().sub(tmpA).setY(0).normalize();
        const torsoDown = tmpC.clone().sub(tmpA).setY(0).normalize();
        const flare = THREE.MathUtils.radToDeg(
          Math.acos(THREE.MathUtils.clamp(upperDir.dot(torsoDown), -1, 1)),
        );
        maxElbowFlareDeg = Math.max(maxElbowFlareDeg, flare);
      }

      const palmY = sampleMinY(["LeftHand", "RightHand"], m);
      const pinkyY = sampleMinY(["LeftHandPinky1", "RightHandPinky1"], m);
      const toeY = sampleMinY(["LeftToeBase", "RightToeBase"], m);
      const chestY = sampleMinY(["Spine2", "Spine1"], m);
      const headY = sampleMinY(["Head"], m);
      minPalmY = Math.min(minPalmY, palmY);
      maxPalmY = Math.max(maxPalmY, palmY);
      minPinkyY = Math.min(minPinkyY, pinkyY);
      maxPinkyY = Math.max(maxPinkyY, pinkyY);
      minToeY = Math.min(minToeY, toeY);
      minChestY = Math.min(minChestY, chestY);
      minHeadY = Math.min(minHeadY, headY);

      expect(diag.leftFootTargetErrorM).toBeLessThan(0.004);
      expect(diag.rightFootTargetErrorM).toBeLessThan(0.004);
      expect(diag.leftHandTargetErrorM).toBeLessThan(0.005);
      expect(diag.rightHandTargetErrorM).toBeLessThan(0.005);
    }

    for (let i = 1; i < leftHandPositions.length; i += 1) {
      maxHandSlideM = Math.max(
        maxHandSlideM,
        leftHandPositions[i].distanceTo(leftHandPositions[0]),
      );
      maxToeSlideM = Math.max(maxToeSlideM, leftToePositions[i].distanceTo(leftToePositions[0]));
    }

    console.log("PUSH-UP VERIFIED METRICS:", {
      topElbowDeg: +topElbowDeg.toFixed(1),
      bottomElbowDeg: +bottomElbowDeg.toFixed(1),
      maxWristDeg: +maxWristDeg.toFixed(1),
      maxElbowFlareDeg: +maxElbowFlareDeg.toFixed(1),
      maxHandSlideMm: +(maxHandSlideM * 1000).toFixed(2),
      maxToeSlideMm: +(maxToeSlideM * 1000).toFixed(2),
      palmMinYRange: [+minPalmY.toFixed(4), +maxPalmY.toFixed(4)],
      pinkyMinYRange: [+minPinkyY.toFixed(4), +maxPinkyY.toFixed(4)],
      minToeY: +minToeY.toFixed(4),
      minChestY: +minChestY.toFixed(4),
      minHeadY: +minHeadY.toFixed(4),
    });

    // Crisp lockout (was 55.7°!) and deep bottom bend without locking to 0°.
    expect(topElbowDeg).toBeLessThan(26);
    expect(topElbowDeg).toBeGreaterThan(8);
    expect(bottomElbowDeg).toBeGreaterThan(100);
    // Zero hand/foot sliding (< 1 mm across entire rep).
    expect(maxHandSlideM).toBeLessThan(0.002);
    expect(maxToeSlideM).toBeLessThan(0.002);
    // Ground-flush palms (no 1.3 cm palm float or 3.3 cm pinky hover, no clipping).
    expect(minPalmY).toBeGreaterThan(-0.004);
    expect(maxPalmY).toBeLessThan(0.006);
    expect(maxPinkyY).toBeLessThan(0.015);
    expect(minToeY).toBeGreaterThan(-0.004);
    expect(minChestY).toBeGreaterThan(0.045);
    expect(minHeadY).toBeGreaterThan(0.04);
    // Natural anatomical wrist extension limit.
    expect(maxWristDeg).toBeLessThanOrEqual(86);

    // Verify deterministic scrub & replay (jumping to phase 0.5 then back to 0 produces identical bones).
    runner!.restoreBase();
    mixer.setTime(0);
    runner!.update(0, 0, true);
    const replayRef = rig!.leftArm.foreArm.quaternion.clone();
    runner!.restoreBase();
    mixer.setTime(clip.duration * 0.5);
    runner!.update(0.5, 0, true);
    runner!.restoreBase();
    mixer.setTime(0);
    runner!.update(0, 0, true);
    expect(rig!.leftArm.foreArm.quaternion.angleTo(replayRef)).toBeLessThan(1e-4);

    // Verify paused frame calls remain 100% static even across repeated evaluations.
    const pausedRef = rig!.hips.position.clone();
    const pausedArm = rig!.leftArm.shoulder.quaternion.clone();
    for (let i = 0; i < 10; i += 1) {
      runner!.restoreBase();
      runner!.update(0, 0, false);
    }
    expect(rig!.hips.position.distanceTo(pausedRef)).toBeLessThan(1e-6);
    expect(rig!.leftArm.shoulder.quaternion.angleTo(pausedArm)).toBeLessThan(1e-6);

    // Ensure solveTwoBoneIK also handles unreachable targets safely without NaN.
    const dummyRes = solveTwoBoneIK(
      rig!.leftArm.arm,
      rig!.leftArm.foreArm,
      rig!.leftArm.hand,
      rig!.leftArm.upperLength,
      rig!.leftArm.lowerLength,
      new THREE.Vector3(10, 10, 10),
      new THREE.Vector3(0, 0, -1),
      rig!.rootMatrixWorldInv,
      new THREE.Quaternion(),
    );
    expect(dummyRes.clamped).toBe(true);
    expect(Number.isFinite(dummyRes.bendAngleDeg)).toBe(true);
  });
});
