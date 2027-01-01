import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import * as THREE from "three";
import { EXERCISE_MEDIA } from "../../../../data/exerciseMedia";
import { DEFAULT_FIST_GRIP_CM, EQUIPMENT_URLS, EXERCISE_EQUIPMENT } from "../equipmentRegistry";

const PUBLIC_DIR = path.resolve(process.cwd(), "public");
const MANIFEST_PATH = path.join(PUBLIC_DIR, "models", "equipment", "manifest.json");

interface ManifestAsset {
  id: string;
  file: string;
  nodes: number;
  meshes: number;
  materials: number;
  verts: number;
  tris: number;
  bytes: number;
  bbox: { min: [number, number, number]; max: [number, number, number] };
  meta: Record<string, unknown>;
}

function loadGlb(url: string) {
  const fullPath = path.join(PUBLIC_DIR, url.replace(/^\//, ""));
  const buf = fs.readFileSync(fullPath);
  const magic = buf.readUInt32LE(0);
  const version = buf.readUInt32LE(4);
  const totalLen = buf.readUInt32LE(8);
  const jsonLen = buf.readUInt32LE(12);
  const jsonType = buf.readUInt32LE(16);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8"));
  return { buf, magic, version, totalLen, jsonType, json };
}

async function parseWithThree(buf: Buffer) {
  const ab = new Uint8Array(buf).buffer;
  const loader = new GLTFLoader();
  return new Promise<THREE.Group>((resolve, reject) => {
    loader.parse(ab, "", (gltf) => resolve(gltf.scene), reject);
  });
}

describe("Bloodshot procedural gym equipment GLBs", () => {
  it("exports a valid manifest covering every registered asset URL", () => {
    const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8")) as {
      generator: string;
      units: string;
      assets: ManifestAsset[];
    };
    expect(manifest.generator).toBe("bloodshot-preziv-equipment");
    expect(manifest.units).toBe("m");

    const byFile = new Map(manifest.assets.map((a) => [`/models/equipment/${a.file}`, a]));
    for (const url of Object.values(EQUIPMENT_URLS)) {
      const entry = byFile.get(url);
      expect(entry, `Missing manifest entry for ${url}`).toBeDefined();
      expect(entry!.tris).toBeGreaterThan(0);
      expect(entry!.tris).toBeLessThan(3500);
      expect(entry!.bytes).toBeLessThan(180_000);
    }
  });

  it("validates GLB 2.0 integrity, named PBR materials, and Three.js loading for all assets", async () => {
    for (const url of Object.values(EQUIPMENT_URLS)) {
      const glb = loadGlb(url);
      expect(glb.magic).toBe(0x46546c67);
      expect(glb.version).toBe(2);
      expect(glb.totalLen).toBe(glb.buf.length);
      expect(glb.jsonType).toBe(0x4e4f534a);
      expect(glb.json.asset.version).toBe("2.0");
      expect(glb.json.asset.extras?.units).toBe("m");

      for (const mat of glb.json.materials ?? []) {
        expect(typeof mat.name).toBe("string");
        expect(mat.name.length).toBeGreaterThan(0);
      }

      const scene = await parseWithThree(glb.buf);
      let meshCount = 0;
      let triCount = 0;
      scene.traverse((obj) => {
        expect(Number.isFinite(obj.position.x)).toBe(true);
        expect(Number.isFinite(obj.position.y)).toBe(true);
        expect(Number.isFinite(obj.position.z)).toBe(true);
        expect(Number.isFinite(obj.quaternion.w)).toBe(true);
        expect(Number.isFinite(obj.scale.x)).toBe(true);
        if ((obj as THREE.Mesh).isMesh) {
          meshCount += 1;
          const mesh = obj as THREE.Mesh;
          expect(mesh.geometry.attributes.position.count).toBeGreaterThan(0);
          expect(mesh.geometry.attributes.normal.count).toBe(
            mesh.geometry.attributes.position.count,
          );
          expect(mesh.geometry.attributes.uv.count).toBe(mesh.geometry.attributes.position.count);
          triCount += mesh.geometry.index
            ? mesh.geometry.index.count / 3
            : mesh.geometry.attributes.position.count / 3;
        }
      });
      expect(meshCount).toBeGreaterThan(0);
      expect(triCount).toBeGreaterThan(0);
      expect(triCount).toBeLessThan(3500);
    }
  });

  it("preserves real-world meter scale, floor contact, grip pivots, and hinge nodes", async () => {
    // Flat bench seated at Y = 0.0, IPF height ~0.44 m
    const flatScene = await parseWithThree(loadGlb(EQUIPMENT_URLS.flatBench).buf);
    const flatBox = new THREE.Box3().setFromObject(flatScene);
    expect(flatBox.min.y).toBeCloseTo(0, 3);
    expect(flatBox.max.y).toBeCloseTo(0.44, 2);

    // Adjustable bench has stationary feet at Y = 0.0 and functional hinge pivots
    const adjScene = await parseWithThree(loadGlb(EQUIPMENT_URLS.adjustableBench).buf);
    const adjBoxFlat = new THREE.Box3().setFromObject(adjScene);
    expect(adjBoxFlat.min.y).toBeCloseTo(0, 3);
    const backrest = adjScene.getObjectByName("backrest_pivot");
    const seat = adjScene.getObjectByName("seat_pivot");
    expect(backrest).toBeDefined();
    expect(seat).toBeDefined();
    backrest!.rotation.x = THREE.MathUtils.degToRad(80);
    seat!.rotation.x = THREE.MathUtils.degToRad(-10);
    adjScene.updateMatrixWorld(true);
    const adjBoxRaised = new THREE.Box3().setFromObject(adjScene);
    expect(adjBoxRaised.max.y).toBeGreaterThan(1.1);

    // Hex dumbbell centered at grip pivot (0, 0, 0) symmetrically along X
    const dbScene = await parseWithThree(loadGlb(EQUIPMENT_URLS.hexDumbbell).buf);
    const dbBox = new THREE.Box3().setFromObject(dbScene);
    const dbCenter = dbBox.getCenter(new THREE.Vector3());
    expect(dbCenter.x).toBeCloseTo(0, 3);
    expect(dbCenter.y).toBeCloseTo(0, 3);
    expect(dbCenter.z).toBeCloseTo(0, 3);

    // Olympic barbell is ~2.20 m long with removable collars & plate mount anchors
    const barScene = await parseWithThree(loadGlb(EQUIPMENT_URLS.barbell).buf);
    const barBox = new THREE.Box3().setFromObject(barScene);
    expect(barBox.max.x - barBox.min.x).toBeCloseTo(2.2, 2);
    expect(barScene.getObjectByName("plate_mount_left_0")).toBeDefined();
    expect(barScene.getObjectByName("plate_mount_right_0")).toBeDefined();
    expect(barScene.getObjectByName("collar_left")).toBeDefined();
    expect(barScene.getObjectByName("collar_right")).toBeDefined();

    // Kettlebell flat base sits at Y = 0.0
    const kbScene = await parseWithThree(loadGlb(EQUIPMENT_URLS.kettlebell).buf);
    const kbBox = new THREE.Box3().setFromObject(kbScene);
    expect(kbBox.min.y).toBeCloseTo(0, 3);
    expect(kbBox.max.y).toBeGreaterThan(0.23);

    // 20 kg plate matches 450 mm IWF diameter centered on bore axis X
    const p20Scene = await parseWithThree(loadGlb(EQUIPMENT_URLS.weightPlate20kg).buf);
    const p20Box = new THREE.Box3().setFromObject(p20Scene);
    expect(p20Box.max.y - p20Box.min.y).toBeCloseTo(0.45, 2);
    expect(p20Box.getCenter(new THREE.Vector3()).length()).toBeLessThan(0.002);
  });

  it("maps only registered PREZIV exercises with symmetric hand grip anchors", () => {
    expect(DEFAULT_FIST_GRIP_CM[0]).toBe(0);
    expect(DEFAULT_FIST_GRIP_CM[1]).toBeGreaterThan(10);
    for (const exId of Object.keys(EXERCISE_EQUIPMENT)) {
      expect(EXERCISE_MEDIA[exId], `Unknown exercise ID ${exId}`).toBeDefined();
    }
  });
});
