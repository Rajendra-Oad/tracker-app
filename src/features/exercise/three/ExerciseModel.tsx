import { clone } from "three/addons/utils/SkeletonUtils.js";
import { attachEquipment } from "./equipment";
import { GymEquipment } from "./GymEquipment";
import { bodyScale, clipLayout, floor as FLOOR_Y, isV2Motion, motionId } from "./clipLayout";
import { createProceduralRigRunner } from "./rig/proceduralLayer";
import { IS_QA_ENABLED, isQaFrozen, registerQaModel } from "./qaBridge";
import { useEffect, useLayoutEffect, useMemo, useRef, type ComponentProps } from "react";
import { useFrame, useLoader, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { usesAnatomyAtlas } from "../../../data/exerciseMedia";
import { installPushUpMaterial } from "./pushUpMaterial";
import { installAnatomyMaterial, type AnatomySelection } from "./anatomyMaterial";
import {
  ALL_REGIONS,
  ANATOMY_PALETTE,
  blendVertexRegionColor,
  buildAnatomyFrame,
  computeVertexRegionWeights,
  regionToTone,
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

const PALM_SOLE_OFFSET = 0.032;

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

  // Authored, normalized UBYTE mask streams from the PREZIV partitioned GLB.
  // Read once and cache as float region weights; older models use the fallback below.
  const authoredMasks = [0, 1, 2].map(
    (lane) =>
      child.geometry.getAttribute(`_preziv_mask_${lane}`) ??
      child.geometry.getAttribute(`_PREZIV_MASK_${lane}`),
  );
  const authoredVertexCount = child.geometry.attributes.position.count;
  if (
    authoredMasks.every(
      (attribute) =>
        attribute != null && attribute.count === authoredVertexCount && attribute.itemSize === 4,
    )
  ) {
    const packed = new Float32Array(authoredVertexCount * ALL_REGIONS.length);
    for (let vertex = 0; vertex < authoredVertexCount; vertex += 1) {
      for (let region = 0; region < ALL_REGIONS.length; region += 1) {
        packed[vertex * ALL_REGIONS.length + region] = authoredMasks[
          Math.floor(region / 4)
        ]!.getComponent(vertex, region % 4);
      }
    }
    child.geometry.userData._htfRegionWeights = packed;
    return packed;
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

type Props = Omit<ComponentProps<typeof PlayerBody>, "atlas">;
export default function ExerciseModel(props: Props) {
  return usesAnatomyAtlas(props.modelUrl) ? <MappedBody {...props} /> : <PlayerBody {...props} />;
}

function MappedBody(props: Props) {
  const limit = useThree((state) => state.gl.capabilities.maxTextureSize);
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const size = limit < 2048 || (memory && memory <= 4) ? 1024 : 2048;
  const atlas = useLoader(THREE.TextureLoader, `/models/anatomy/${size}.png`);
  useLayoutEffect(() => {
    atlas.flipY = false;
    atlas.colorSpace = THREE.NoColorSpace;
    atlas.magFilter = atlas.minFilter = THREE.NearestFilter;
    atlas.generateMipmaps = false;
    atlas.needsUpdate = true;
  }, [atlas]);
  return <PlayerBody {...props} atlas={atlas} />;
}

function PlayerBody({
  anatomy,
  atlas,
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
  theme = "dark",
  palette,
  onBounds,
  onReady,
}: {
  anatomy?: AnatomySelection;
  atlas?: THREE.Texture;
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
  theme?: "light" | "dark";
  palette: ScenePalette;
  onBounds?: (bounds: ModelBoundsInfo) => void;
  onReady?: () => void;
}) {
  const group = useRef<THREE.Group | null>(null);
  const layout = clipLayout(modelUrl);
  const v2 = isV2Motion(modelUrl);
  // A separate loader cache key keeps the skin shared across exercises; v2 loads sparse morph body lazily.
  const asset = useGLTF(
    layout ? (v2 ? "/models/motions/v2/body.glb" : "/models/motions/body.glb") : modelUrl,
  );
  const motion = useGLTF(modelUrl);
  const scene = useMemo(
    () => (layout ? (clone(asset.scene) as THREE.Group) : asset.scene),
    [asset, layout],
  );
  const animations = useMemo(() => {
    const raw = motion.animations;
    if (!raw?.length) return raw;
    const baseClip = raw[0];
    type MorphTrackMeta = {
      nodeName: string;
      targetNames: string[];
      times: number[];
      values: number[];
    };
    // drei's useGLTF uses three-stdlib GLTFLoader, which omits animationDef.extras on AnimationClip.userData;
    // read motion.parser.json.animations[0].extras as primary fallback so baked morph tracks always bind.
    const parserJson = (
      motion as unknown as {
        parser?: {
          json?: { animations?: Array<{ extras?: { prezivMorphTracks?: MorphTrackMeta } }> };
        };
      }
    ).parser?.json;
    const meta =
      (baseClip.userData as { prezivMorphTracks?: MorphTrackMeta } | undefined)
        ?.prezivMorphTracks ?? parserJson?.animations?.[0]?.extras?.prezivMorphTracks;
    if (!meta || !meta.targetNames?.length || !meta.times?.length) return raw;
    const skinned = scene.getObjectByProperty("isSkinnedMesh", true) as
      THREE.SkinnedMesh | undefined;
    const dict = skinned?.morphTargetDictionary;
    if (!skinned || !dict) return raw;

    const frameCount = meta.times.length;
    const stride = meta.targetNames.length;
    const extraTracks: THREE.KeyframeTrack[] = [];
    for (let k = 0; k < stride; k += 1) {
      const targetName = meta.targetNames[k];
      const morphIdx = dict[targetName];
      if (morphIdx === undefined) continue;
      const trackValues = new Float32Array(frameCount);
      let anyNonZero = false;
      for (let f = 0; f < frameCount; f += 1) {
        const val = meta.values[f * stride + k] ?? 0;
        trackValues[f] = val;
        if (Math.abs(val) > 1e-4) anyNonZero = true;
      }
      if (!anyNonZero) continue;
      extraTracks.push(
        new THREE.NumberKeyframeTrack(
          `${skinned.name}.morphTargetInfluences[${morphIdx}]`,
          meta.times,
          trackValues,
        ),
      );
    }
    if (!extraTracks.length) return raw;
    const enriched = new THREE.AnimationClip(
      baseClip.name,
      baseClip.duration,
      [...baseClip.tracks, ...extraTracks],
      baseClip.blendMode,
    );
    enriched.userData = { ...(baseClip.userData ?? {}), prezivMorphTracks: meta };
    return [enriched, ...raw.slice(1)];
  }, [motion, scene]);
  useLayoutEffect(() => attachEquipment(scene, modelUrl), [scene, modelUrl]);
  useEffect(
    () => () => {
      if (layout)
        scene.traverse((child) => {
          if (child instanceof THREE.SkinnedMesh) child.skeleton.dispose();
        });
    },
    [scene, layout],
  );
  const bakedFloor =
    Boolean(layout) || modelUrl === "/models/plank.glb" || modelUrl === "/models/lunges.glb";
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

  const clipId = motionId(modelUrl);
  const rigRunner = useMemo(() => createProceduralRigRunner(scene, clipId), [scene, clipId]);
  const pendingSnap = useRef(true);

  // Play and clean up clip actions inside useLayoutEffect so React StrictMode remounts never flash T-pose before paint.
  useLayoutEffect(() => {
    if (!mixer || !animations?.length) return undefined;
    const action = mixer.clipAction(animations[0]);
    rigRunner?.restoreBase();
    action.reset();
    action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    action.clampWhenFinished = !loop;
    action.play();
    mixer.setTime(0);
    mixer.update(0);
    pendingSnap.current = true;
    rigRunner?.update(0, 0, true);
    return () => {
      rigRunner?.restoreBase();
      action.stop();
    };
  }, [mixer, rigRunner, animations, exercise, loop, restartKey]);

  useEffect(() => {
    if (mixer) mixer.timeScale = speed * (slow ? 0.45 : 1);
  }, [mixer, speed, slow]);

  useEffect(() => {
    syntheticPhase.current = 0;
    if (mixer) {
      rigRunner?.restoreBase();
      mixer.setTime(0);
      mixer.update(0);
      pendingSnap.current = true;
      rigRunner?.update(0, 0, true);
    }
  }, [mixer, rigRunner, exercise, restartKey]);

  useEffect(() => {
    if (timelineSeek === null) return;
    const clamped = THREE.MathUtils.clamp(timelineSeek, 0, 1);
    syntheticPhase.current = clamped;
    if (!mixer || !animations?.length) return;
    const action = mixer.existingAction(animations[0]);
    if (action) {
      rigRunner?.restoreBase();
      action.time = clamped * (action.getClip().duration || 1);
      mixer.update(0);
      pendingSnap.current = true;
      rigRunner?.update(clamped, 0, true);
    }
  }, [mixer, rigRunner, animations, timelineSeek]);

  useEffect(() => {
    if (!group.current || bakedFloor) return;
    group.current.position.set(0, 0, 0);
    group.current.rotation.set(0, 0, 0);
  }, [exercise, bakedFloor]);

  useEffect(() => {
    if (scene) {
      onReady?.();
    }
  }, [scene, modelUrl, onReady]);

  useFrame((_, delta) => {
    // Clamp frame delta so tab switches or low-end stalls never explode mixer or damping steps.
    const dt = Math.min(delta, 0.05);
    let progress = 0;
    if (mixer && animations?.length) {
      const action = mixer.existingAction(animations[0]);
      const duration = action?.getClip().duration || 1;
      if (playing && !isQaFrozen()) {
        // Restore untampered post-mixer pose before stepping so untracked bones never drift.
        rigRunner?.restoreBase();
        mixer.update(dt);
        progress = THREE.MathUtils.euclideanModulo(action?.time || mixer.time, duration) / duration;
        rigRunner?.update(progress, dt, pendingSnap.current);
        pendingSnap.current = false;
      } else {
        if (!onTimeline && bakedFloor) return;
        progress = THREE.MathUtils.euclideanModulo(action?.time || mixer.time, duration) / duration;
      }
      if (!onTimeline && bakedFloor) return;
    } else {
      const cycleDuration = 2.4;
      const rate = speed * (slow ? 0.45 : 1);
      if (playing) {
        const next = syntheticPhase.current + (dt * rate) / cycleDuration;
        syntheticPhase.current = loop
          ? THREE.MathUtils.euclideanModulo(next, 1)
          : Math.min(1, next);
      }
      progress = syntheticPhase.current;
    }

    if (onTimeline) onTimeline(progress);

    if (!bakedFloor && groundContact && group.current && contactBones.length) {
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

  // Register deterministic seek/freeze QA bridge strictly in dev/qa builds (tree-shaken in prod).
  useEffect(() => {
    if (!IS_QA_ENABLED || !mixer || !animations?.length) return undefined;
    const duration = animations[0].duration || 1;
    return registerQaModel({
      modelUrl,
      scene,
      duration,
      setFrozen: (frozen) => {
        if (frozen) pendingSnap.current = true;
      },
      seek(phase: number) {
        const clamped = THREE.MathUtils.clamp(phase, 0, 1);
        const action = mixer.existingAction(animations[0]);
        if (!action) return null;
        rigRunner?.restoreBase();
        action.time = clamped * (action.getClip().duration || 1);
        mixer.update(0);
        pendingSnap.current = true;
        return rigRunner?.update(clamped, 0, true) ?? null;
      },
      getDiagnostics: () => rigRunner?.diagnostics ?? null,
    });
  }, [scene, modelUrl, mixer, animations, rigRunner]);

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

    if (layout) {
      scene.scale.setScalar(bodyScale);
      scene.position.set(0, FLOOR_Y, -layout.center * bodyScale);
      scene.updateMatrixWorld(true);
      if (rigRunner) {
        rigRunner.restoreBase();
        if (mixer && animations?.length) {
          mixer.setTime(0);
          mixer.update(0);
        }
        rigRunner.update(0, 0, true);
      }
      const height = layout.height * bodyScale;
      onBounds?.({ height, centerY: FLOOR_Y + height / 2, maxSpan: Math.max(height, 2.05) });
      return;
    }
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
    const scaleFactor = bakedFloor
      ? 1.1
      : 2.05 / Math.max(posedSize.x, posedSize.y, posedSize.z, 0.001);
    scene.scale.setScalar(scaleFactor);
    if (bakedFloor) {
      // These clips pin the skin to Y=0. Centre the full stride, not just the standing pose.
      scene.position.set(0, FLOOR_Y, modelUrl === "/models/lunges.glb" ? -0.49 : 0);
    } else {
      scene.position.set(-posedCenter.x * scaleFactor, 0, -posedCenter.z * scaleFactor);
    }
    scene.updateMatrixWorld(true);

    let minY = Infinity;
    let maxY = -Infinity;
    const sources = contactBones.length ? contactBones : allBones;
    for (const bone of sources) {
      bone.getWorldPosition(tempVec.current);
      if (tempVec.current.y < minY) minY = tempVec.current.y;
    }
    if (!bakedFloor && Number.isFinite(minY)) {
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
  }, [
    scene,
    mixer,
    rigRunner,
    animations,
    exercise,
    allBones,
    contactBones,
    onBounds,
    bakedFloor,
    modelUrl,
    layout,
  ]);

  const illustration = useRef<ReturnType<typeof installAnatomyMaterial> | null>(null);
  useLayoutEffect(() => {
    const body = scene.getObjectByProperty("isSkinnedMesh", true);
    if (!(body instanceof THREE.SkinnedMesh) || !body.geometry.hasAttribute("_preziv_soft_2"))
      return;
    const style =
      atlas && body.geometry.hasAttribute("uv")
        ? installAnatomyMaterial(body, atlas)
        : installPushUpMaterial(body);
    illustration.current = style;
    return () => {
      style.dispose();
      illustration.current = null;
    };
  }, [scene, atlas]);

  useLayoutEffect(() => {
    illustration.current?.setTheme(theme);
  }, [theme, scene, atlas]);

  // Selection changes only the palette uniforms on the illustrated body.
  useLayoutEffect(() => {
    if (illustration.current) {
      const isolated = isolationMode && (selectedRegions.size > 0 || Boolean(anatomy?.ids.length));
      const worked = activeRegions.size
        ? activeRegions
        : new Set(ALL_REGIONS.filter((region) => fallbackActiveTones.has(regionToTone(region))));
      illustration.current.highlight(
        isolated ? selectedRegions : worked,
        isolated,
        musclesVisible,
        anatomy,
      );
      return;
    }

    const toneColors: Record<string, THREE.Color> = {
      chest: new THREE.Color(palette.chest),
      shoulders: new THREE.Color(palette.shoulders),
      arms: new THREE.Color(palette.arms),
      core: new THREE.Color(palette.core),
      back: new THREE.Color(palette.back),
      legs: new THREE.Color(palette.legs),
      neutral: new THREE.Color(palette.neutral),
    };
    for (const region of ALL_REGIONS) toneColors[region] = new THREE.Color(ANATOMY_PALETTE[region]);
    toneColors.neutral = new THREE.Color(ANATOMY_PALETTE.neutral);
    const blendedColor = new THREE.Color();

    scene.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh || obj.userData.isGymEquipment) return;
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
        if (
          !colorAttr ||
          colorAttr.count !== vertexCount ||
          colorAttr.itemSize !== 3 ||
          !(colorAttr.array instanceof Float32Array)
        ) {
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
          metalness: 0,
          clearcoat: 0,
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
    atlas,
    anatomy,
    musclesVisible,
    activeRegions,
    selectedRegions,
    isolationMode,
    fallbackActiveTones,
    palette,
  ]);

  return (
    <>
      <primitive ref={group} object={scene} dispose={null} />
      {layout && <GymEquipment bodyScene={scene} modelUrl={modelUrl} />}
    </>
  );
}
