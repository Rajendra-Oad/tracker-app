import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";

const FLOOR_Y = -0.74;
const PALM_SOLE_OFFSET = 0.032;

function resolveBoneTone(boneName, activeSet) {
  if (/head|neck|hand|thumb|index|middle|ring|pinky|toe/.test(boneName)) return "neutral";
  if (/spine2/.test(boneName)) {
    if (activeSet.has("chest")) return "chest";
    if (activeSet.has("back")) return "back";
    return "neutral";
  }
  if (/shoulder/.test(boneName)) return activeSet.has("shoulders") ? "shoulders" : "neutral";
  if (/arm|forearm/.test(boneName)) return activeSet.has("arms") ? "arms" : "neutral";
  if (/spine1|spine|hips/.test(boneName)) {
    if (activeSet.has("core")) return "core";
    if (activeSet.has("back")) return "back";
    return "neutral";
  }
  if (/upleg|leg|foot/.test(boneName)) return activeSet.has("legs") ? "legs" : "neutral";
  return "neutral";
}

export default function ExerciseModel({
  exercise,
  modelUrl = "/models/push-up.glb",
  groundContact = false,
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
}) {
  const group = useRef();
  const { scene, animations } = useGLTF(modelUrl);
  const animationPhase = useRef(0);
  const syntheticPhase = useRef(0);
  const tempVec = useRef(new THREE.Vector3());

  const contactBones = useMemo(() => {
    const bones = [];
    scene.traverse((child) => {
      if (!child.isBone) return;
      const name = child.name.toLowerCase();
      if (/hand(?!.*(thumb|index|middle|ring|pinky))|toebase|foot/.test(name)) {
        bones.push(child);
      }
    });
    return bones;
  }, [scene]);

  const allBones = useMemo(() => {
    const bones = [];
    scene.traverse((child) => {
      if (child.isBone) bones.push(child);
    });
    return bones;
  }, [scene]);

  const mixer = useMemo(() => {
    if (!animations?.length) return null;
    return new THREE.AnimationMixer(scene);
  }, [scene, animations]);

  // Play and clean up clip actions inside useEffect so React StrictMode remounts never leave the rig frozen in T-pose.
  useEffect(() => {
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
        syntheticPhase.current = loop ? THREE.MathUtils.euclideanModulo(next, 1) : Math.min(1, next);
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

  useEffect(() => {
    const activeSet = new Set(musclesVisible ? activeTones : []);
    const toneColors = {
      chest: new THREE.Color(palette.chest),
      shoulders: new THREE.Color(palette.shoulders),
      arms: new THREE.Color(palette.arms),
      core: new THREE.Color(palette.core),
      back: new THREE.Color(palette.back),
      legs: new THREE.Color(palette.legs),
      neutral: new THREE.Color(palette.neutral),
    };
    const blendedColor = new THREE.Color();

    scene.traverse((child) => {
      if (!child.isMesh) return;
      const skinIndex = child.geometry.attributes.skinIndex;
      const skinWeight = child.geometry.attributes.skinWeight;
      if (child.isSkinnedMesh && skinIndex && skinWeight) {
        const boneNames = child.skeleton.bones.map((bone) => bone.name.toLowerCase());
        const vertexCount = child.geometry.attributes.position.count;
        const vertexColors = new Float32Array(vertexCount * 3);

        for (let vertex = 0; vertex < vertexCount; vertex += 1) {
          let r = 0;
          let g = 0;
          let b = 0;
          let totalW = 0;
          for (let lane = 0; lane < 4; lane += 1) {
            const weight = skinWeight.getComponent(vertex, lane);
            if (weight <= 0.001) continue;
            const boneIdx = skinIndex.getComponent(vertex, lane);
            const boneName = boneNames[boneIdx] || "";
            const tone = resolveBoneTone(boneName, activeSet);
            const c = toneColors[tone] || toneColors.neutral;
            r += c.r * weight;
            g += c.g * weight;
            b += c.b * weight;
            totalW += weight;
          }
          if (totalW > 0) {
            blendedColor.setRGB(r / totalW, g / totalW, b / totalW);
          } else {
            blendedColor.copy(toneColors.neutral);
          }
          if (isolationMode && selectedMuscle) {
            let strongestBone = 0;
            let strongestWeight = 0;
            for (let lane = 0; lane < 4; lane += 1) {
              const w = skinWeight.getComponent(vertex, lane);
              if (w > strongestWeight) {
                strongestWeight = w;
                strongestBone = skinIndex.getComponent(vertex, lane);
              }
            }
            const boneName = boneNames[strongestBone] || "";
            const selectedRegion = selectedMuscle === "chest"
              ? /spine2/
              : selectedMuscle === "triceps"
                ? /arm|forearm/
                : selectedMuscle === "shoulders"
                  ? /shoulder/
                  : selectedMuscle === "core"
                    ? /spine1|spine|hips/
                    : selectedMuscle === "back"
                      ? /spine/
                      : /upleg|leg|foot|toe/;
            if (!selectedRegion.test(boneName)) blendedColor.copy(toneColors.neutral).multiplyScalar(0.5);
          }
          vertexColors[vertex * 3] = blendedColor.r;
          vertexColors[vertex * 3 + 1] = blendedColor.g;
          vertexColors[vertex * 3 + 2] = blendedColor.b;
        }
        child.geometry.setAttribute("color", new THREE.BufferAttribute(vertexColors, 3));
      }
      child.material = new THREE.MeshPhysicalMaterial({
        map: null,
        vertexColors: Boolean(child.geometry.attributes.color),
        roughness: 0.48,
        metalness: 0.04,
        clearcoat: 0.1,
        clearcoatRoughness: 0.65,
        emissive: new THREE.Color("#000000"),
        emissiveIntensity: 0,
      });
      child.castShadow = true;
      child.receiveShadow = true;
    });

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
    const sources = contactBones.length ? contactBones : allBones;
    for (const bone of sources) {
      bone.getWorldPosition(tempVec.current);
      if (tempVec.current.y < minY) minY = tempVec.current.y;
    }
    if (Number.isFinite(minY)) {
      scene.position.y = FLOOR_Y + PALM_SOLE_OFFSET - minY;
    }
  }, [scene, mixer, animations, exercise, musclesVisible, activeTones, selectedMuscle, isolationMode, palette, allBones, contactBones]);

  return <primitive ref={group} object={scene} position={[0, 0, 0]} />;
}
