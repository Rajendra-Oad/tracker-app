import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import gsap from "gsap";
import * as THREE from "three";
import anatomyRows from "../../../data/pushUpAnatomy.json";
import { resolveMuscleRegions, type MuscleRegion } from "./muscleMapping";
import type { ModelBoundsInfo } from "./ExerciseModel";
import { IS_QA_ENABLED, registerQaCamera } from "./qaBridge";

type Vec3Tuple = [number, number, number];
export type CameraView = "straight" | "rear" | "front" | "back" | "left" | "right";

interface OrbitControlsLike {
  target?: THREE.Vector3;
  update?: () => void;
  addEventListener?: (type: "start", listener: () => void) => void;
  removeEventListener?: (type: "start", listener: () => void) => void;
}

const DEFAULT_TARGET: Vec3Tuple = [0, -0.52, 0];

/**
 * GSAP camera choreography controller.
 *
 * Ownership rules:
 * - Drives ONLY `camera.position` and `controls.target` — never touches skeleton bones
 *   or Three.js `AnimationMixer` transforms.
 * - Uses a single GSAP timeline per transition (no separate requestAnimationFrame loop).
 * - Cancels any active tween IMMEDIATELY on OrbitControls `"start"` interaction so manual
 *   orbit/touch always wins with zero snapping.
 * - Keeps the camera strictly stationary during exercise demonstrations by default.
 * - Respects `prefers-reduced-motion` and adapts transition framing to mobile viewports.
 */
export default function CameraRig({
  exerciseKey,
  strideView = false,
  fitPushUp = false,
  cameraView,
  selectedMuscle,
  inspectionId,
  autoTrack,
  modelBounds,
}: {
  exerciseKey?: string;
  strideView?: boolean;
  fitPushUp?: boolean;
  cameraView: CameraView;
  selectedMuscle?: string | null;
  inspectionId?: number;
  autoTrack?: boolean;
  modelBounds?: ModelBoundsInfo | null;
}) {
  const { camera, controls, scene, size } = useThree();
  const trackingRef = useRef(new THREE.Vector3(...DEFAULT_TARGET));
  const activeTimelineRef = useRef<gsap.core.Timeline | null>(null);
  const lastExerciseKeyRef = useRef<string | undefined>(exerciseKey);
  const settledForKeyRef = useRef<string | null>(null);
  const presetsRef = useRef<Record<string, { position: Vec3Tuple; target: Vec3Tuple }>>({});

  // Reusable scratch vectors to keep tween `onUpdate` allocation-free.
  const targetVecRef = useRef(new THREE.Vector3());
  const posVecRef = useRef(new THREE.Vector3());

  useFrame(() => {
    if (autoTrack && !controls) {
      camera.lookAt(trackingRef.current);
    }
  });

  useEffect(() => {
    const isStanding = Boolean(modelBounds && modelBounds.height > 0.9);
    const targetY = isStanding && modelBounds ? modelBounds.centerY : DEFAULT_TARGET[1];
    const baseTarget: Vec3Tuple = [0, targetY, 0];
    // Give narrow mobile viewports slight extra camera distance so orbiting transitions stay clear of edges.
    const aspect = size.height > 0 ? size.width / size.height : 1;
    const mobileScale = aspect < 0.9 ? 1.06 : 1;
    const distScale =
      (isStanding && modelBounds ? Math.max(1.28, modelBounds.height * 0.66) : 1) * mobileScale;

    const presets: Record<CameraView, { position: Vec3Tuple; target: Vec3Tuple }> = {
      straight: { position: [0, targetY + 0.18, 3.1 * distScale], target: baseTarget },
      rear: { position: [0, targetY + 0.18, -3.1 * distScale], target: baseTarget },
      // Three-quarter hero view (`front` preset)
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
    if (strideView && cameraView === "front") {
      preset.position = [2.85 * distScale, targetY + 0.38, 1.12 * distScale];
    }
    if (fitPushUp && (cameraView === "left" || cameraView === "right")) {
      preset.position[0] = (cameraView === "left" ? -3.08 : 3.08) * mobileScale;
    }
    presetsRef.current = {
      default: {
        position: [...preset.position] as Vec3Tuple,
        target: [...preset.target] as Vec3Tuple,
      },
      "3/4": {
        position: [...presets.front.position] as Vec3Tuple,
        target: [...presets.front.target] as Vec3Tuple,
      },
      front: {
        position: [...presets.straight.position] as Vec3Tuple,
        target: [...presets.straight.target] as Vec3Tuple,
      },
      side: {
        position: [
          fitPushUp ? 3.08 * mobileScale : 2.65 * distScale,
          targetY + (isStanding ? 0.2 : 0.8),
          0,
        ],
        target: [...baseTarget] as Vec3Tuple,
      },
      rear: {
        position: [...presets.rear.position] as Vec3Tuple,
        target: [...presets.rear.target] as Vec3Tuple,
      },
    };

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
        position: fitPushUp
          ? [1.58 * mobileScale, targetY + 0.36, 2.5 * mobileScale]
          : [1.85 * distScale, targetY + 0.6, 1.75 * distScale],
        target: fitPushUp ? [0.08, targetY + 0.17, 0.22] : [0.12, targetY + 0.15, 0.18],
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

    const inspected = inspectionId ? anatomyRows[inspectionId - 1] : undefined;
    const regions = selectedMuscle ? [...resolveMuscleRegions([selectedMuscle])] : [];
    const primaryRegion = regions[0] || null;
    let chosen = primaryRegion ? focusViews[primaryRegion] : preset;
    if (inspected) {
      const region = inspected.parent;
      const view =
        region === "hip"
          ? focusViews.glutes
          : region === "shin"
            ? focusViews.calves
            : region === "adductors"
              ? focusViews.quads
              : (focusViews[region as MuscleRegion] ?? preset);
      const sign = inspected.side === "left" ? 1 : -1;
      const [x, y, z] = view.position;
      const [tx, ty, tz] = view.target;
      chosen = {
        position: [sign * Math.abs(x), y, z],
        target: [sign * Math.abs(tx), ty, tz],
      };
    }

    trackingRef.current.set(...chosen.target);
    const orbitControls = controls as OrbitControlsLike | null;
    const startPos = camera.position.clone();
    const endPos = new THREE.Vector3(...chosen.position);
    const startTarget = orbitControls?.target
      ? orbitControls.target.clone()
      : new THREE.Vector3(...baseTarget);
    const endTarget = new THREE.Vector3(...chosen.target);

    // Cancel any previous camera tween cleanly before starting the next transition.
    activeTimelineRef.current?.kill();
    activeTimelineRef.current = null;

    const applyExact = (pos: THREE.Vector3, tgt: THREE.Vector3) => {
      camera.position.copy(pos);
      if (orbitControls?.target) {
        orbitControls.target.copy(tgt);
        orbitControls.update?.();
      } else {
        camera.lookAt(tgt);
      }
    };

    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const exerciseChanged =
      settledForKeyRef.current !== null &&
      exerciseKey !== undefined &&
      exerciseKey !== lastExerciseKeyRef.current;
    const isInitialFrame = settledForKeyRef.current === null || (!exerciseChanged && !modelBounds);
    lastExerciseKeyRef.current = exerciseKey;

    // Snap immediately on first paint (and until initial modelBounds arrive) so demos start stationary.
    if (isInitialFrame || (modelBounds && settledForKeyRef.current === "pending")) {
      settledForKeyRef.current = modelBounds ? (exerciseKey ?? "ready") : "pending";
      applyExact(endPos, endTarget);
      return;
    }
    if (modelBounds && settledForKeyRef.current !== (exerciseKey ?? "ready") && !exerciseChanged) {
      settledForKeyRef.current = exerciseKey ?? "ready";
    }

    if (reduced) {
      applyExact(endPos, endTarget);
      return;
    }

    const from = new THREE.Spherical().setFromVector3(startPos.sub(startTarget));
    const to = new THREE.Spherical().setFromVector3(endPos.sub(endTarget));
    const shortestTurn = Math.atan2(
      Math.sin(to.theta - from.theta),
      Math.cos(to.theta - from.theta),
    );
    const proxy = {
      radius: from.radius,
      phi: from.phi,
      theta: from.theta,
      tx: startTarget.x,
      ty: startTarget.y,
      tz: startTarget.z,
    };

    // If distance & angles are already settled, skip creating a zero-delta tween.
    if (
      Math.abs(to.radius - from.radius) < 1e-3 &&
      Math.abs(to.phi - from.phi) < 1e-3 &&
      Math.abs(shortestTurn) < 1e-3 &&
      startTarget.distanceTo(endTarget) < 1e-3
    ) {
      return;
    }

    const isMuscleFocus = Boolean(primaryRegion || inspected);
    const duration = exerciseChanged ? 0.62 : isMuscleFocus ? 0.52 : 0.48;
    const ease = exerciseChanged ? "power2.inOut" : isMuscleFocus ? "power3.out" : "power2.out";

    const tl = gsap.timeline({
      defaults: { duration, ease },
      onUpdate: () => {
        const tgt = targetVecRef.current.set(proxy.tx, proxy.ty, proxy.tz);
        const pos = posVecRef.current
          .setFromSphericalCoords(proxy.radius, proxy.phi, proxy.theta)
          .add(tgt);
        camera.position.copy(pos);
        if (orbitControls?.target) {
          orbitControls.target.copy(tgt);
          orbitControls.update?.();
        } else {
          camera.lookAt(tgt);
        }
      },
      onComplete: () => {
        if (activeTimelineRef.current === tl) activeTimelineRef.current = null;
      },
    });

    // Spherical orbit arc prevents passing through the character's torso when switching sides.
    tl.to(
      proxy,
      {
        radius: to.radius,
        phi: to.phi,
        theta: from.theta + shortestTurn,
        tx: endTarget.x,
        ty: endTarget.y,
        tz: endTarget.z,
      },
      0,
    );

    activeTimelineRef.current = tl;

    const cancelActiveTween = () => {
      if (activeTimelineRef.current) {
        activeTimelineRef.current.kill();
        activeTimelineRef.current = null;
      }
    };

    orbitControls?.addEventListener?.("start", cancelActiveTween);
    return () => {
      cancelActiveTween();
      orbitControls?.removeEventListener?.("start", cancelActiveTween);
    };
  }, [
    camera,
    controls,
    cameraView,
    selectedMuscle,
    modelBounds,
    fitPushUp,
    inspectionId,
    strideView,
    exerciseKey,
    size.width,
    size.height,
  ]);

  useEffect(() => {
    if (!IS_QA_ENABLED) return undefined;
    const orbitControls = controls as OrbitControlsLike | null;
    const cancelTween = () => {
      if (activeTimelineRef.current) {
        activeTimelineRef.current.kill();
        activeTimelineRef.current = null;
      }
    };
    return registerQaCamera({
      camera,
      controls: orbitControls,
      r3fScene: scene,
      cancelTween,
      setCameraPreset: (presetName) => {
        const chosen = presetsRef.current[presetName] ?? presetsRef.current.default;
        if (!chosen) return;
        camera.position.set(...chosen.position);
        if (orbitControls?.target) {
          orbitControls.target.set(...chosen.target);
          orbitControls.update?.();
        } else {
          camera.lookAt(...chosen.target);
        }
      },
    });
  }, [camera, controls, scene]);

  return null;
}
