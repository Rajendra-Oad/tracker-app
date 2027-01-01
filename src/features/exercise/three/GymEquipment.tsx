import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { bodyScale, clipLayout, floor as FLOOR_Y, motionId } from "./clipLayout";
import {
  EXERCISE_EQUIPMENT,
  type BarbellPlateSlot,
  type BarbellSyncSpec,
  type HandGripSpec,
  type StationaryEquipmentSpec,
} from "./equipmentRegistry";

const CM_PER_METER = 100;
const COLLAR_HALF_WIDTH_M = 0.024;
const PLATE_GAP_M = 0.003;

function tagEquipmentTree(root: THREE.Object3D, label: string) {
  root.name = label;
  root.userData.isGymEquipment = true;
  root.traverse((obj) => {
    obj.userData.isGymEquipment = true;
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        if (mat instanceof THREE.MeshStandardMaterial) {
          mat.needsUpdate = true;
        }
      }
    }
  });
}

function StationaryAsset({
  spec,
  clipCenter,
}: {
  spec: StationaryEquipmentSpec;
  clipCenter: number;
}) {
  const gltf = useGLTF(spec.url);
  const instance = useMemo(() => {
    const cloned = gltf.scene.clone(true);
    tagEquipmentTree(cloned, `equipment:${spec.url}`);
    return cloned;
  }, [gltf.scene, spec.url]);

  useLayoutEffect(() => {
    const zOffset = spec.scaleZWithBody
      ? (spec.offset[2] - clipCenter) * bodyScale
      : spec.offset[2];
    instance.position.set(spec.offset[0], FLOOR_Y + spec.offset[1], zOffset);
    instance.rotation.set(0, spec.rotationY ?? 0, 0);
    instance.scale.setScalar(spec.scale ?? 1);

    if (spec.backrestAngleDeg !== undefined) {
      const backrest = instance.getObjectByName("backrest_pivot");
      if (backrest) {
        // Right-hand rule: backrest extends along -Z, so +X rotation raises it upright (+Y).
        backrest.rotation.x = THREE.MathUtils.degToRad(spec.backrestAngleDeg);
      }
    }
    if (spec.seatAngleDeg !== undefined) {
      const seat = instance.getObjectByName("seat_pivot");
      if (seat) {
        // Right-hand rule: seat extends along +Z, so -X rotation tilts its front edge upward (+Y).
        seat.rotation.x = THREE.MathUtils.degToRad(-spec.seatAngleDeg);
      }
    }
    instance.updateMatrixWorld(true);
  }, [instance, spec, clipCenter]);

  return <primitive object={instance} dispose={null} />;
}

function HandDumbbells({ bodyScene, spec }: { bodyScene: THREE.Group; spec: HandGripSpec }) {
  const gltf = useGLTF(spec.url);

  useEffect(() => {
    const attached: THREE.Object3D[] = [];
    const scaleFactor = (spec.scale ?? 1) * CM_PER_METER;
    const [ox, oy, oz] = spec.gripOffsetCm;
    const [rx, ry, rz] = spec.rotationEuler ?? [0, 0, 0];

    for (const side of spec.sides) {
      const hand = bodyScene.getObjectByName(`mixamorig${side}Hand`);
      if (!hand) continue;

      const anchor = new THREE.Group();
      anchor.name = `grip_${side.toLowerCase()}`;
      anchor.userData.isGymEquipment = true;
      anchor.position.set(ox, oy, oz);
      anchor.rotation.set(rx, ry, rz);
      anchor.scale.setScalar(scaleFactor);

      const prop = gltf.scene.clone(true);
      tagEquipmentTree(prop, `dumbbell_${side.toLowerCase()}`);
      anchor.add(prop);

      hand.add(anchor);
      attached.push(anchor);
    }

    return () => {
      for (const node of attached) {
        node.removeFromParent();
      }
    };
  }, [bodyScene, gltf.scene, spec]);

  return null;
}

function MountedPlate({
  plate,
  xPos,
  side,
  slot,
}: {
  plate: BarbellPlateSlot;
  xPos: number;
  side: "left" | "right";
  slot: number;
}) {
  const gltf = useGLTF(plate.url);
  const mesh = useMemo(() => {
    const cloned = gltf.scene.clone(true);
    tagEquipmentTree(cloned, `plate_${side}_${slot}`);
    return cloned;
  }, [gltf.scene, side, slot]);

  useLayoutEffect(() => {
    mesh.position.set(xPos, 0, 0);
    mesh.rotation.set(0, 0, 0);
    mesh.scale.setScalar(1);
    mesh.updateMatrixWorld(true);
  }, [mesh, xPos]);

  return <primitive object={mesh} dispose={null} />;
}

function SyncedBarbell({ bodyScene, spec }: { bodyScene: THREE.Group; spec: BarbellSyncSpec }) {
  const gltf = useGLTF(spec.url);
  const barRef = useRef<THREE.Group | null>(null);
  const leftWorld = useMemo(() => new THREE.Vector3(), []);
  const rightWorld = useMemo(() => new THREE.Vector3(), []);
  const mid = useMemo(() => new THREE.Vector3(), []);
  const dir = useMemo(() => new THREE.Vector3(), []);
  const xAxis = useMemo(() => new THREE.Vector3(1, 0, 0), []);
  const quat = useMemo(() => new THREE.Quaternion(), []);
  const leftLocal = useMemo(
    () => new THREE.Vector3(...spec.leftGripOffsetCm),
    [spec.leftGripOffsetCm],
  );
  const rightLocal = useMemo(
    () => new THREE.Vector3(...spec.rightGripOffsetCm),
    [spec.rightGripOffsetCm],
  );

  // Stack removable plates symmetrically outward from the inner flange and clamp collars tight.
  const { platePlacements, collarX } = useMemo(() => {
    const placements: Array<{
      plate: BarbellPlateSlot;
      x: number;
      side: "left" | "right";
      slot: number;
    }> = [];
    let cursor = spec.sleeveStartX + 0.004;
    const plates = spec.plates ?? [];
    for (let slot = 0; slot < plates.length; slot += 1) {
      const plate = plates[slot];
      const cx = cursor + plate.thicknessM * 0.5;
      placements.push({ plate, x: -cx, side: "left", slot });
      placements.push({ plate, x: cx, side: "right", slot });
      cursor += plate.thicknessM + PLATE_GAP_M;
    }
    return {
      platePlacements: placements,
      collarX: cursor + COLLAR_HALF_WIDTH_M + 0.002,
    };
  }, [spec.plates, spec.sleeveStartX]);

  const barInstance = useMemo(() => {
    const cloned = gltf.scene.clone(true);
    tagEquipmentTree(cloned, "equipment:barbell");
    return cloned;
  }, [gltf.scene]);

  useLayoutEffect(() => {
    const leftCollar = barInstance.getObjectByName("collar_left");
    const rightCollar = barInstance.getObjectByName("collar_right");
    if (leftCollar) {
      leftCollar.matrixAutoUpdate = true;
      leftCollar.position.set(-collarX, 0, 0);
      leftCollar.rotation.set(0, 0, 0);
      leftCollar.scale.setScalar(1);
    }
    if (rightCollar) {
      rightCollar.matrixAutoUpdate = true;
      rightCollar.position.set(collarX, 0, 0);
      rightCollar.rotation.set(0, 0, 0);
      rightCollar.scale.setScalar(1);
    }
    barInstance.updateMatrixWorld(true);
  }, [barInstance, collarX]);

  const updateBarPose = useMemo(() => {
    return () => {
      const group = barRef.current;
      if (!group) return;
      const leftHand = bodyScene.getObjectByName("mixamorigLeftHand");
      const rightHand = bodyScene.getObjectByName("mixamorigRightHand");
      if (!leftHand || !rightHand) return;

      bodyScene.updateMatrixWorld(true);
      leftWorld.copy(leftLocal).applyMatrix4(leftHand.matrixWorld);
      rightWorld.copy(rightLocal).applyMatrix4(rightHand.matrixWorld);

      mid.addVectors(leftWorld, rightWorld).multiplyScalar(0.5);
      dir.subVectors(rightWorld, leftWorld);
      if (dir.lengthSq() > 1e-6) {
        dir.normalize();
        quat.setFromUnitVectors(xAxis, dir);
        group.quaternion.copy(quat);
      }
      group.position.copy(mid);
      group.scale.setScalar(spec.scale ?? 1);
    };
  }, [bodyScene, dir, leftLocal, leftWorld, mid, quat, rightLocal, rightWorld, spec.scale, xAxis]);

  useLayoutEffect(() => {
    updateBarPose();
  }, [updateBarPose, barInstance]);

  useFrame(() => {
    updateBarPose();
  });

  return (
    <group ref={barRef} name="barbell_sync_root" userData={{ isGymEquipment: true }}>
      <primitive object={barInstance} dispose={null} />
      {platePlacements.map(({ plate, x, side, slot }) => (
        <Suspense key={`${side}-${slot}-${plate.url}`} fallback={null}>
          <MountedPlate plate={plate} xPos={x} side={side} slot={slot} />
        </Suspense>
      ))}
    </group>
  );
}

/**
 * Renders Bloodshot-generated low-poly GLB equipment synchronized with the human rig
 * without mutating the anatomical `SkinnedMesh` or `body.glb`.
 */
export function GymEquipment({
  bodyScene,
  modelUrl,
}: {
  bodyScene: THREE.Group;
  modelUrl: string;
}) {
  const id = motionId(modelUrl);
  const layout = clipLayout(modelUrl);
  const config = id ? EXERCISE_EQUIPMENT[id] : undefined;
  if (!id || !layout || !config) return null;

  return (
    <>
      {config.stationary?.map((spec, idx) => (
        <Suspense key={`${id}-stat-${idx}-${spec.url}`} fallback={null}>
          <StationaryAsset spec={spec} clipCenter={layout.center} />
        </Suspense>
      ))}
      {config.dumbbells && (
        <Suspense fallback={null}>
          <HandDumbbells bodyScene={bodyScene} spec={config.dumbbells} />
        </Suspense>
      )}
      {config.barbell && (
        <Suspense fallback={null}>
          <SyncedBarbell bodyScene={bodyScene} spec={config.barbell} />
        </Suspense>
      )}
    </>
  );
}
