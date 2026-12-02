import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { resolveMuscleRegions, type MuscleRegion } from "./muscleMapping";
import type { ModelBoundsInfo } from "./ExerciseModel";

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
  modelBounds,
}: {
  cameraView: CameraView;
  selectedMuscle?: string | null;
  autoTrack?: boolean;
  modelBounds?: ModelBoundsInfo | null;
}) {
  const { camera, controls } = useThree();
  const trackingRef = useRef(new THREE.Vector3(...DEFAULT_TARGET));

  useFrame(() => {
    if (autoTrack && !controls) {
      camera.lookAt(trackingRef.current);
    }
  });

  useEffect(() => {
    const isStanding = Boolean(modelBounds && modelBounds.height > 0.9);
    const targetY = isStanding && modelBounds ? modelBounds.centerY : DEFAULT_TARGET[1];
    const baseTarget: Vec3Tuple = [0, targetY, 0];
    const distScale = isStanding && modelBounds ? Math.max(1.28, modelBounds.height * 0.66) : 1;

    const presets: Record<CameraView, { position: Vec3Tuple; target: Vec3Tuple }> = {
      front: {
        position: [1.95 * distScale, targetY + (isStanding ? 0.28 : 0.9), 2.35 * distScale],
        target: baseTarget,
      },
      back: {
        position: [-1.95 * distScale, targetY + (isStanding ? 0.28 : 0.9), -2.35 * distScale],
        target: baseTarget,
      },
      left: {
        position: [-2.65 * distScale, targetY + (isStanding ? 0.2 : 0.8), 0],
        target: baseTarget,
      },
      right: {
        position: [2.65 * distScale, targetY + (isStanding ? 0.2 : 0.8), 0],
        target: baseTarget,
      },
    };
    const preset = presets[cameraView] || presets.front;

    // Ground-leveled viewing angles around the push-up rig (`FLOOR_Y = -0.74`).
    const focusViews: Record<MuscleRegion, { position: Vec3Tuple; target: Vec3Tuple }> = {
      chest: {
        position: [1.35 * distScale, targetY + 0.3, 2.05 * distScale],
        target: [0.05, targetY, 0.15],
      },
      triceps: {
        position: [2.15 * distScale, targetY + 0.6, 1.15 * distScale],
        target: [0.22, targetY + 0.05, 0.08],
      },
      biceps: {
        position: [1.95 * distScale, targetY + 0.4, 1.55 * distScale],
        target: [0.18, targetY + 0.05, 0.1],
      },
      forearms: {
        position: [2.15 * distScale, targetY + 0.2, 1.25 * distScale],
        target: [0.25, targetY - 0.05, 0.1],
      },
      shoulders: {
        position: [1.85 * distScale, targetY + 0.6, 1.75 * distScale],
        target: [0.12, targetY + 0.15, 0.18],
      },
      core: {
        position: [2.35 * distScale, targetY + 0.3, 0.45 * distScale],
        target: [0, targetY, -0.05],
      },
      back: {
        position: [-1.65 * distScale, targetY + 0.9, -1.45 * distScale],
        target: [0, targetY + 0.1, 0.05],
      },
      glutes: {
        position: [-2.05 * distScale, targetY + 0.4, -1.35 * distScale],
        target: [0, targetY - 0.1, -0.15],
      },
      quads: {
        position: [2.05 * distScale, targetY + 0.1, 1.65 * distScale],
        target: [0, targetY - 0.15, 0],
      },
      hamstrings: {
        position: [-2.05 * distScale, targetY + 0.2, -1.65 * distScale],
        target: [0, targetY - 0.15, 0],
      },
      calves: {
        position: [-1.95 * distScale, targetY - 0.1, -2.05 * distScale],
        target: [0, targetY - 0.3, 0],
      },
    };

    const regions = selectedMuscle ? [...resolveMuscleRegions([selectedMuscle])] : [];
    const primaryRegion = regions[0] || null;
    const chosen = primaryRegion && focusViews[primaryRegion] ? focusViews[primaryRegion] : preset;

    trackingRef.current.set(...chosen.target);
    const startPos = camera.position.clone();
    const endPos = new THREE.Vector3(...chosen.position);
    const orbitControls = controls as OrbitControlsLike | null;
    const startTarget = orbitControls?.target
      ? orbitControls.target.clone()
      : new THREE.Vector3(...baseTarget);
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
  }, [camera, controls, cameraView, selectedMuscle, modelBounds]);

  return null;
}
