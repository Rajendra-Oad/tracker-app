import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { EXERCISE_MEDIA } from "../../../data/exerciseMedia";
import {
  ALL_REGIONS,
  blendVertexRegionColor,
  buildAnatomyFrame,
  computeVertexRegionWeights,
  resolveMuscleRegions,
  resolveNamedMuscleRegion,
  resolveRegionDisplayTone,
  type MuscleRegion,
} from "./muscleMapping";

export interface ScenePalette {
  chest: string;
  shoulders: string;
  arms: string;
  core: string;
  back: string;
  legs: string;
  neutral: string;
  gridSection: string;
}

export interface ModelBoundsInfo {
  centerY: number;
  height: number;
  maxSpan: number;
}

type TaggedMaterial = THREE.MeshPhysicalMaterial & { _htfVertexMaterial?: boolean };

const FLOOR_Y = -0.74;
const PALM_SOLE_OFFSET = 0.032;

for (const entry of Object.values(EXERCISE_MEDIA)) {
  if (entry.modelUrl) {
    useGLTF.preload(entry.modelUrl);
  }
}

function ensureGeometryRegionWeights(child: THREE.Mesh): Float32Array | null {
  const skinIndex = child.geometry.attributes.skinIndex;
  const skinWeight = child.geometry.attributes.skinWeight;
  const skinned = child as THREE.SkinnedMesh;
  if (!skinned.isSkinnedMesh || !skinIndex || !skinWeight || !skinned.skeleton?.bones?.length) {
    return null;
  }
  const existing = child.geometry.userData._htfRegionWeights as Float32Array | undefined;
  if (existing) {
    return existing;
  }

  const posAttr = child.geometry.attributes.position;
  const normAttr = child.geometry.attributes.normal;
  const boneNames = skinned.skeleton.bones.map((bone) => bone.name.toLowerCase());
  const frame = buildAnatomyFrame(child.geometry, boneNames);
  const vertexCount = posAttr.count;
  const stride = ALL_REGIONS.length;
  const packedWeights = new Float32Array(vertexCount * stride);
  const pos = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const boneIndices = [0, 0, 0, 0];
  const boneWeights = [0, 0, 0, 0];
  const scratchWeights: Partial<Record<MuscleRegion, number>> = {};

  for (let v = 0; v < vertexCount; v += 1) {
    pos.fromBufferAttribute(posAttr, v);
    if (normAttr) {
      normal.fromBufferAttribute(normAttr, v);
    } else {
      normal.copy(frame.frontAxis);
    }
    for (let lane = 0; lane < 4; lane += 1) {
      boneIndices[lane] = skinIndex.getComponent(v, lane);
      boneWeights[lane] = skinWeight.getComponent(v, lane);
    }
    computeVertexRegionWeights(
      boneNames,
      boneIndices,
      boneWeights,
      pos,
      normal,
      frame,
      scratchWeights,
    );
    const baseOffset = v * stride;
    for (let rIdx = 0; rIdx < stride; rIdx += 1) {
      packedWeights[baseOffset + rIdx] = scratchWeights[ALL_REGIONS[rIdx]] || 0;
    }
  }

  child.geometry.userData._htfRegionWeights = packedWeights;
  return packedWeights;
}

export default function ExerciseModel({
  exercise,
  modelUrl = "/models/push-up.glb",
  groundContact = false,
  muscles = [],
  activeTones = ["chest", "shoulders", "arms", "core"],
  playing,
  slow,
  speed,
  loop,
  restartKey,
  musclesVisible,
  onTimeline,
  timelineSeek,
  selectedMuscle,
  isolationMode,
  palette,
  onBounds,
}: {
  exercise: string;
  modelUrl?: string;
  groundContact?: boolean;
  muscles?: string[];
  activeTones?: string[];
  playing: boolean;
  slow: boolean;
  speed: number;
  loop: boolean;
  restartKey: number;
  musclesVisible: boolean;
  onTimeline?: (progress: number) => void;
  timelineSeek: number | null;
  selectedMuscle: string | null;
  isolationMode: boolean;
  palette: ScenePalette;
  onBounds?: (bounds: ModelBoundsInfo) => void;
}) {
  const group = useRef<THREE.Group | null>(null);
  const { scene, animations } = useGLTF(modelUrl);
  const animationPhase = useRef(0);
  const syntheticPhase = useRef(0);
  const tempVec = useRef(new THREE.Vector3());

  const activeRegions = useMemo(() => resolveMuscleRegions(muscles), [muscles]);
  const selectedRegions = useMemo(
    () => (selectedMuscle ? resolveMuscleRegions([selectedMuscle]) : new Set<MuscleRegion>()),
    [selectedMuscle],
  );
  const fallbackActiveTones = useMemo(() => new Set(activeTones), [activeTones]);

  const contactBones = useMemo(() => {
    const bones: THREE.Bone[] = [];
    scene.traverse((child) => {
      if (!(child as THREE.Bone).isBone) return;
      const name = child.name.toLowerCase();
      if (/hand(?!.*(thumb|index|middle|ring|pinky))|toebase|foot/.test(name)) {
        bones.push(child as THREE.Bone);
      }
    });
    return bones;
  }, [scene]);

  const allBones = useMemo(() => {
    const bones: THREE.Bone[] = [];
    scene.traverse((child) => {
      if ((child as THREE.Bone).isBone) bones.push(child as THREE.Bone);
    });
    return bones;
  }, [scene]);

  const mixer = useMemo(() => {
    if (!animations?.length) return null;
    const nextMixer = new THREE.AnimationMixer(scene);
    // Evaluate frame 0 immediately so the first synchronous render never flashes the standing bind pose.
    const action = nextMixer.clipAction(animations[0]);
    action.play();
    nextMixer.setTime(0);
    nextMixer.update(0);
    return nextMixer;
  }, [scene, animations]);

  // Play and clean up clip actions inside useLayoutEffect so React StrictMode remounts never flash T-pose before paint.
  useLayoutEffect(() => {
    if (!mixer || !animations?.length) return undefined;
    const action = mixer.clipAction(animations[0]);
    action.reset();
    action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    action.clampWhenFinished = !loop;
    action.play();
    mixer.setTime(0);
    mixer.update(0);
    return () => {
      action.stop();
    };
  }, [mixer, animations, exercise, loop, restartKey]);

  useEffect(() => {
    if (mixer) mixer.timeScale = speed * (slow ? 0.45 : 1);
  }, [mixer, speed, slow]);

  useEffect(() => {
    syntheticPhase.current = 0;
    if (mixer) {
      mixer.setTime(0);
      mixer.update(0);
    }
  }, [mixer, exercise, restartKey]);

  useEffect(() => {
    if (timelineSeek === null) return;
    const clamped = THREE.MathUtils.clamp(timelineSeek, 0, 1);
    syntheticPhase.current = clamped;
    if (!mixer || !animations?.length) return;
    const action = mixer.existingAction(animations[0]);
    if (action) {
      action.time = clamped * (action.getClip().duration || 1);
      mixer.update(0);
    }
  }, [mixer, animations, timelineSeek]);

  useEffect(() => {
    if (!group.current) return;
    group.current.position.set(0, 0, 0);
    group.current.rotation.set(0, 0, 0);
  }, [exercise]);

  useFrame((_, delta) => {
    let progress = 0;
    if (mixer && animations?.length) {
      if (playing) mixer.update(delta);
      const action = mixer.existingAction(animations[0]);
      const duration = action?.getClip().duration || 1;
      progress = THREE.MathUtils.euclideanModulo(action?.time || mixer.time, duration) / duration;
    } else {
      const cycleDuration = 2.4;
      const rate = speed * (slow ? 0.45 : 1);
      if (playing) {
        const next = syntheticPhase.current + (delta * rate) / cycleDuration;
        syntheticPhase.current = loop
          ? THREE.MathUtils.euclideanModulo(next, 1)
          : Math.min(1, next);
      }
      progress = syntheticPhase.current;
    }

    if (onTimeline) onTimeline(progress);
    animationPhase.current = progress;

    if (groundContact && group.current && contactBones.length) {
      group.current.position.y = 0;
      group.current.updateMatrixWorld(true);
      let minContactY = Infinity;
      for (const bone of contactBones) {
        bone.getWorldPosition(tempVec.current);
        if (tempVec.current.y < minContactY) minContactY = tempVec.current.y;
      }
      if (Number.isFinite(minContactY)) {
        group.current.position.y = FLOOR_Y + PALM_SOLE_OFFSET - minContactY;
      }
    }
  });

  // One-time scene scaling & ground alignment per model/exercise (before first paint).
  useLayoutEffect(() => {
    scene.position.set(0, 0, 0);
    scene.rotation.set(0, 0, 0);
    scene.scale.setScalar(1);
    if (mixer && animations?.length) {
      const action = mixer.clipAction(animations[0]);
      action.play();
      mixer.setTime(0);
      mixer.update(0);
    }
    scene.updateMatrixWorld(true);

    // Measure posed bone bounds rather than bind-pose Box3 so horizontal ground placement stays accurate.
    const posedBounds = new THREE.Box3();
    if (allBones.length) {
      for (const bone of allBones) {
        bone.getWorldPosition(tempVec.current);
        posedBounds.expandByPoint(tempVec.current);
      }
    } else {
      posedBounds.setFromObject(scene);
    }
    const posedSize = posedBounds.getSize(new THREE.Vector3());
    const posedCenter = posedBounds.getCenter(new THREE.Vector3());
    const scaleFactor = 2.05 / Math.max(posedSize.x, posedSize.y, posedSize.z, 0.001);
    scene.scale.setScalar(scaleFactor);
    scene.position.set(-posedCenter.x * scaleFactor, 0, -posedCenter.z * scaleFactor);
    scene.updateMatrixWorld(true);

    let minY = Infinity;
    let maxY = -Infinity;
    const sources = contactBones.length ? contactBones : allBones;
    for (const bone of sources) {
      bone.getWorldPosition(tempVec.current);
      if (tempVec.current.y < minY) minY = tempVec.current.y;
    }
    if (Number.isFinite(minY)) {
      scene.position.y = FLOOR_Y + PALM_SOLE_OFFSET - minY;
      scene.updateMatrixWorld(true);
    }

    minY = Infinity;
    for (const bone of allBones) {
      bone.getWorldPosition(tempVec.current);
      if (tempVec.current.y < minY) minY = tempVec.current.y;
      if (tempVec.current.y > maxY) maxY = tempVec.current.y;
    }
    if (onBounds && Number.isFinite(minY) && Number.isFinite(maxY)) {
      const height = Math.max(0.4, maxY - minY + 0.16);
      const centerY = (minY + maxY) * 0.5 + 0.04;
      const maxSpan = Math.max(posedSize.x, posedSize.y, posedSize.z) * scaleFactor;
      onBounds({ centerY, height, maxSpan });
    }
  }, [scene, mixer, animations, exercise, allBones, contactBones, onBounds]);

  // Vertex & named-mesh muscle highlighting (fast recolor before paint without resetting playback).
  useLayoutEffect(() => {
    const toneColors: Record<string, THREE.Color> = {
      chest: new THREE.Color(palette.chest),
      shoulders: new THREE.Color(palette.shoulders),
      arms: new THREE.Color(palette.arms),
      core: new THREE.Color(palette.core),
      back: new THREE.Color(palette.back),
      legs: new THREE.Color(palette.legs),
      neutral: new THREE.Color(palette.neutral),
    };
    const blendedColor = new THREE.Color();

    scene.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const child = obj as THREE.Mesh;

      // Support segmented `.glb` models with explicit muscle mesh or material names.
      const matName = !Array.isArray(child.material) ? child.material?.name : undefined;
      const namedRegion = resolveNamedMuscleRegion(child.name) || resolveNamedMuscleRegion(matName);

      if (namedRegion) {
        const { tone, dimmed } = resolveRegionDisplayTone({
          region: namedRegion,
          musclesVisible,
          activeRegions,
          selectedRegions,
          isolationMode,
          fallbackActiveTones,
        });
        const color = (toneColors[tone] || toneColors.neutral).clone();
        if (dimmed) color.multiplyScalar(0.55);
        child.material = new THREE.MeshPhysicalMaterial({
          color,
          roughness: 0.45,
          metalness: 0.04,
          clearcoat: 0.12,
          clearcoatRoughness: 0.6,
          emissive:
            tone !== "neutral" && isolationMode
              ? color.clone().multiplyScalar(0.18)
              : new THREE.Color("#000000"),
          emissiveIntensity: tone !== "neutral" && isolationMode ? 0.35 : 0,
        });
        child.castShadow = true;
        child.receiveShadow = true;
        return;
      }

      const packedWeights = ensureGeometryRegionWeights(child);
      if (packedWeights) {
        const stride = ALL_REGIONS.length;
        const vertexCount = Math.floor(packedWeights.length / stride);
        let colorAttr = child.geometry.attributes.color;
        if (!colorAttr || colorAttr.count !== vertexCount) {
          colorAttr = new THREE.BufferAttribute(new Float32Array(vertexCount * 3), 3);
          child.geometry.setAttribute("color", colorAttr);
        }
        const vertexColors = colorAttr.array as Float32Array;
        const baseNeutralColor =
          isolationMode && selectedRegions.size > 0
            ? toneColors.neutral.clone().multiplyScalar(0.58)
            : toneColors.neutral;
        const scratchWeights: Partial<Record<MuscleRegion, number>> = {};

        for (let vertex = 0; vertex < vertexCount; vertex += 1) {
          const baseOffset = vertex * stride;
          for (let rIdx = 0; rIdx < stride; rIdx += 1) {
            scratchWeights[ALL_REGIONS[rIdx]] = packedWeights[baseOffset + rIdx];
          }
          blendVertexRegionColor({
            regionWeights: scratchWeights,
            musclesVisible,
            activeRegions,
            selectedRegions,
            isolationMode,
            fallbackActiveTones,
            toneColors,
            baseNeutralColor,
            outColor: blendedColor,
          });
          vertexColors[vertex * 3] = blendedColor.r;
          vertexColors[vertex * 3 + 1] = blendedColor.g;
          vertexColors[vertex * 3 + 2] = blendedColor.b;
        }
        colorAttr.needsUpdate = true;
      }

      const existingMat = !Array.isArray(child.material)
        ? (child.material as TaggedMaterial | undefined)
        : undefined;
      if (!existingMat || !existingMat._htfVertexMaterial) {
        const nextMat: TaggedMaterial = new THREE.MeshPhysicalMaterial({
          map: null,
          vertexColors: Boolean(child.geometry.attributes.color),
          roughness: 0.48,
          metalness: 0.04,
          clearcoat: 0.1,
          clearcoatRoughness: 0.65,
          emissive: new THREE.Color("#000000"),
          emissiveIntensity: 0,
        });
        nextMat._htfVertexMaterial = true;
        child.material = nextMat;
      }
      child.castShadow = true;
      child.receiveShadow = true;
    });
  }, [
    scene,
    musclesVisible,
    activeRegions,
    selectedRegions,
    isolationMode,
    fallbackActiveTones,
    palette,
  ]);

  return <primitive ref={group} object={scene} position={[0, 0, 0]} />;
}
