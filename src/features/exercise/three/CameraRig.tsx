import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { resolveMuscleRegions, type MuscleRegion } from "./muscleMapping";

type Vec3Tuple = [number, number, number];
export type CameraView = "front" | "back" | "left" | "right";

interface OrbitControlsLike {
  target?: THREE.Vector3;
  update?: () => void;
}

const DEFAULT_TARGET: Vec3Tuple = [0, -0.52, 0];

export default function CameraRig({
  cameraView,
  selectedMuscle,
  autoTrack,
}: {
  cameraView: CameraView;
  selectedMuscle?: string | null;
  autoTrack?: boolean;
}) {
  const { camera, controls } = useThree();
  const trackingRef = useRef(new THREE.Vector3(...DEFAULT_TARGET));

  useFrame(() => {
    if (autoTrack && !controls) {
      camera.lookAt(trackingRef.current);
    }
  });

  useEffect(() => {
    const presets: Record<CameraView, { position: Vec3Tuple; target: Vec3Tuple }> = {
      front: { position: [1.95, 0.38, 2.35], target: DEFAULT_TARGET },
      back: { position: [-1.95, 0.38, -2.35], target: DEFAULT_TARGET },
      left: { position: [-2.65, 0.28, 0], target: DEFAULT_TARGET },
      right: { position: [2.65, 0.28, 0], target: DEFAULT_TARGET },
    };
    const preset = presets[cameraView] || presets.front;

    // Ground-leveled viewing angles around the push-up rig (`FLOOR_Y = -0.74`).
    const focusViews: Record<MuscleRegion, { position: Vec3Tuple; target: Vec3Tuple }> = {
      chest: { position: [1.35, -0.18, 2.05], target: [0.05, -0.45, 0.15] },
      triceps: { position: [2.15, 0.42, 1.15], target: [0.22, -0.42, 0.08] },
      biceps: { position: [1.95, 0.02, 1.55], target: [0.18, -0.44, 0.1] },
      forearms: { position: [2.15, -0.15, 1.25], target: [0.25, -0.58, 0.1] },
      shoulders: { position: [1.85, 0.36, 1.75], target: [0.12, -0.38, 0.18] },
      core: { position: [2.35, -0.12, 0.45], target: [0, -0.48, -0.05] },
      back: { position: [-1.65, 1.25, -1.45], target: [0, -0.45, 0.05] },
      glutes: { position: [-2.05, 0.55, -1.35], target: [0, -0.48, -0.25] },
      quads: { position: [2.05, -0.18, -1.65], target: [0, -0.52, -0.35] },
      hamstrings: { position: [-2.05, 0.45, -1.65], target: [0, -0.5, -0.35] },
      calves: { position: [-1.95, 0.35, -2.05], target: [0, -0.56, -0.55] },
    };

    const regions = selectedMuscle ? [...resolveMuscleRegions([selectedMuscle])] : [];
    const primaryRegion = regions[0] || null;
    const chosen = primaryRegion && focusViews[primaryRegion] ? focusViews[primaryRegion] : preset;

    trackingRef.current.set(...chosen.target);
    const startPos = camera.position.clone();
    const endPos = new THREE.Vector3(...chosen.position);
    const orbitControls = controls as OrbitControlsLike | null;
    const startTarget = orbitControls?.target ? orbitControls.target.clone() : new THREE.Vector3(...DEFAULT_TARGET);
    const endTarget = new THREE.Vector3(...chosen.target);
    const started = performance.now();
    let frameId = 0;

    const move = (now: number) => {
      const t = Math.min((now - started) / 480, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      camera.position.lerpVectors(startPos, endPos, eased);
      if (orbitControls?.target) {
        orbitControls.target.lerpVectors(startTarget, endTarget, eased);
        orbitControls.update?.();
      } else {
        camera.lookAt(endTarget);
      }
      if (t < 1) frameId = requestAnimationFrame(move);
    };

    frameId = requestAnimationFrame(move);
    return () => cancelAnimationFrame(frameId);
  }, [camera, controls, cameraView, selectedMuscle]);

  return null;
}
