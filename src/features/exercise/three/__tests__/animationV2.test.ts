import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import * as THREE from "three";
import { EXERCISE_MEDIA, EXERCISE_MEDIA_V1_FALLBACK } from "../../../../data/exerciseMedia";
import { isV2Motion, motionId } from "../clipLayout";

const V2_BODY = "public/models/motions/v2/body.glb";

async function parseGlb(path: string) {
  await MeshoptDecoder.ready;
  const buf = readFileSync(path);
  return new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), "");
}

describe("PREZIV v2 motion & sparse muscle morph pipeline", () => {
  it("preserves anatomical attributes, skin budget, and sparse morph targets in v2/body.glb", async () => {
    expect(existsSync(V2_BODY)).toBe(true);
    const { scene } = await parseGlb(V2_BODY);
    const mesh = scene.getObjectByProperty("isSkinnedMesh", true) as THREE.SkinnedMesh;
    expect(mesh).toBeDefined();
    expect(mesh.geometry.attributes.position.count).toBe(54194);
    expect(mesh.skeleton.bones.length).toBe(52);
    for (const lane of [0, 1, 2]) {
      expect(mesh.geometry.getAttribute(`_preziv_mask_${lane}`)).toBeDefined();
      expect(mesh.geometry.getAttribute(`_preziv_soft_${lane}`)).toBeDefined();
    }
    expect(mesh.geometry.getAttribute("_mapping_confidence")).toBeDefined();

    // Ensure raw GLB uses sparse accessors rather than dense ~15 MB morph buffers.
    const raw = readFileSync(V2_BODY);
    const doc = JSON.parse(raw.subarray(20, 20 + raw.readUInt32LE(12)).toString("utf8"));
    const targets = doc.meshes[0].primitives[0].targets;
    expect(targets.length).toBe(12);
    for (const t of targets) {
      expect(doc.accessors[t.POSITION].sparse?.count).toBeGreaterThan(100);
      expect(doc.accessors[t.NORMAL].sparse?.count).toBeGreaterThan(100);
    }
    expect(raw.byteLength).toBeLessThan(2_200_000);
  });

  it("wires morph shader includes into anatomyMaterial.ts", () => {
    const src = readFileSync("src/features/exercise/three/anatomyMaterial.ts", "utf8");
    expect(src).toContain("#include <morphtarget_pars_vertex>");
    expect(src).toContain("#include <morphnormal_vertex>");
    expect(src).toContain("#include <morphtarget_vertex>");
  });

  it("keeps all 19 v1 originals intact and resolves all 19 v2 clip URLs", () => {
    const ids = Object.keys(EXERCISE_MEDIA);
    expect(ids.length).toBe(19);
    for (const id of ids) {
      const v2Url = EXERCISE_MEDIA[id].modelUrl!;
      const v1Url = EXERCISE_MEDIA_V1_FALLBACK[id];
      expect(isV2Motion(v2Url)).toBe(true);
      expect(motionId(v2Url)).toBe(id);
      expect(existsSync(`public${v2Url}`)).toBe(true);
      expect(existsSync(`public${v1Url}`)).toBe(true);
    }
  });

  it("validates finite tracks, loop seams, and bounded morph weights across all 19 v2 clips", async () => {
    const { scene } = await parseGlb(V2_BODY);
    const skinned = scene.getObjectByProperty("isSkinnedMesh", true) as THREE.SkinnedMesh;
    const expectedNames = Object.entries(skinned.morphTargetDictionary!)
      .sort((a, b) => a[1] - b[1])
      .map((e) => e[0]);

    for (const id of Object.keys(EXERCISE_MEDIA)) {
      const { animations } = await parseGlb(`public/models/motions/v2/${id}.glb`);
      expect(animations.length).toBeGreaterThanOrEqual(1);
      const clip = animations[0];
      expect(clip.duration).toBeGreaterThan(0);
      for (const track of clip.tracks) {
        for (const v of track.values) {
          expect(Number.isFinite(v), `${id} non-finite in ${track.name}`).toBe(true);
        }
        const width = track.getValueSize();
        const first = track.values.slice(0, width);
        const last = track.values.slice(-width);
        const maxDiff = Math.max(...first.map((x, k) => Math.abs(x - last[k])));
        expect(maxDiff, `${id} seam jump on ${track.name}`).toBeLessThan(0.002);
      }

      const meta = (
        clip.userData as {
          prezivMorphTracks?: { targetNames: string[]; times: number[]; values: number[] };
        }
      ).prezivMorphTracks;
      expect(meta, `${id} missing prezivMorphTracks`).toBeDefined();
      expect(meta!.targetNames).toEqual(expectedNames);
      const n = meta!.times.length;
      const stride = meta!.targetNames.length;
      expect(meta!.values.length).toBe(n * stride);
      for (const w of meta!.values) {
        expect(w).toBeGreaterThanOrEqual(0);
        expect(w).toBeLessThanOrEqual(1.05);
      }
      // Verify exact morph loop seam.
      for (let k = 0; k < stride; k++) {
        expect(meta!.values[(n - 1) * stride + k]).toBe(meta!.values[k]);
      }
    }
  }, 30000);

  it("verifies pilot biomechanical invariants (plank & supinated bicep-curls)", async () => {
    const body = await parseGlb(V2_BODY);
    const mesh = body.scene.getObjectByProperty("isSkinnedMesh", true) as THREE.SkinnedMesh;
    const byName = Object.fromEntries(
      mesh.skeleton.bones.map((b) => [b.name.replace("mixamorig", ""), b]),
    );

    // Check plank v2.
    const plankClip = (await parseGlb("public/models/motions/v2/plank.glb")).animations[0];
    const pMixer = new THREE.AnimationMixer(body.scene);
    pMixer.clipAction(plankClip).play();
    pMixer.setTime(0);
    body.scene.updateMatrixWorld(true);
    const elbow0 = byName.LeftForeArm.getWorldPosition(new THREE.Vector3());
    const toe0 = byName.LeftToeBase.getWorldPosition(new THREE.Vector3());
    pMixer.setTime(plankClip.duration * 0.5);
    body.scene.updateMatrixWorld(true);
    expect(
      byName.LeftForeArm.getWorldPosition(new THREE.Vector3()).distanceTo(elbow0),
    ).toBeLessThan(0.002);
    expect(byName.LeftToeBase.getWorldPosition(new THREE.Vector3()).distanceTo(toe0)).toBeLessThan(
      0.002,
    );
    pMixer.stopAllAction();

    // Check supinated bicep-curls v2 palm orientation & dumbbell clearance.
    const curlBody = await parseGlb(V2_BODY);
    const cMesh = curlBody.scene.getObjectByProperty("isSkinnedMesh", true) as THREE.SkinnedMesh;
    const cByName = Object.fromEntries(
      cMesh.skeleton.bones.map((b) => [b.name.replace("mixamorig", ""), b]),
    );
    const curlClip = (await parseGlb("public/models/motions/v2/bicep-curls.glb")).animations[0];
    const cMixer = new THREE.AnimationMixer(curlBody.scene);
    cMixer.clipAction(curlClip).play();

    cMixer.setTime(0);
    curlBody.scene.updateMatrixWorld(true);
    const palm0 = new THREE.Vector3(0, 0, 1).applyQuaternion(
      cByName.LeftHand.getWorldQuaternion(new THREE.Quaternion()),
    );
    expect(palm0.z).toBeGreaterThan(0.8); // forward-facing supinated bottom

    cMixer.setTime(curlClip.duration * 0.5);
    curlBody.scene.updateMatrixWorld(true);
    const palmTop = new THREE.Vector3(0, 0, 1).applyQuaternion(
      cByName.LeftHand.getWorldQuaternion(new THREE.Quaternion()),
    );
    expect(palmTop.y).toBeGreaterThan(0.6); // palms facing up/back toward shoulders at peak
    const grip = new THREE.Vector3(0, 12.2, 1.4).applyMatrix4(cByName.LeftHand.matrixWorld);
    const hip = cByName.LeftUpLeg.getWorldPosition(new THREE.Vector3());
    expect(Math.abs(grip.x - hip.x)).toBeGreaterThan(0.15); // dumbbell clears thigh cleanly
  });
});
