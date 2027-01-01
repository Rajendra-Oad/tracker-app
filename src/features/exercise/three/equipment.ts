import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { motionId } from "./clipLayout";
import { EXERCISE_EQUIPMENT } from "./equipmentRegistry";

type Part = [number, number, number, number, number, number];

// Metres in the same floor coordinate system as the animation. Renders legacy
// placeholder supports only for exercises not yet migrated to Bloodshot GLBs.
export function attachEquipment(scene: THREE.Group, url: string) {
  const id = motionId(url);
  if (!id) return;
  const legacy = EXERCISE_EQUIPMENT[id]?.legacySupport;
  if (!legacy) return;

  const items: THREE.Mesh[] = [];
  const material = new THREE.MeshStandardMaterial({
    color: 0x657183,
    roughness: 0.63,
    metalness: 0.23,
  });
  function add(parent: THREE.Object3D, parts: THREE.BufferGeometry[]) {
    const geometry = mergeGeometries(parts);
    for (const part of parts) part.dispose();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = "Exercise support";
    mesh.userData.isGymEquipment = true;
    parent.add(mesh);
    items.push(mesh);
  }
  function support(height: number, z: number, width: number, depth: number, back = false) {
    const parts: Part[] = [[width, 0.05, depth, 0, height - 0.025, z]];
    for (const side of [-1, 1]) {
      parts.push([0.044, height - 0.05, 0.06, side * (width / 2 - 0.052), (height - 0.05) / 2, z]);
      parts.push([0.065, 0.032, depth, side * (width / 2 - 0.052), 0.016, z]);
    }
    if (back) parts.push([width, 0.32, 0.042, 0, height + 0.28, z - depth / 2 + 0.022]);
    add(
      scene,
      parts.map(([w, h, d, x, y, zPos]) => new THREE.BoxGeometry(w, h, d).translate(x, y, zPos)),
    );
  }
  if (legacy === "chair-dips") support(0.469, -0.31, 0.68, 0.38, true);
  if (legacy === "seat") support(0.411, 0.055, 0.41, 0.48);
  if (legacy === "table-rows") support(0.944, -0.09, 0.96, 0.5);
  if (legacy === "pull-ups") {
    add(scene, [
      new THREE.CylinderGeometry(0.022, 0.022, 1.24, 20)
        .rotateZ(Math.PI / 2)
        .translate(0, 2.224, -0.035),
    ]);
  }
  return () => {
    for (const mesh of items) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
    material.dispose();
  };
}
