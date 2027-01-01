import { bodyScale, floor, clipLayout, motionId } from "./clipLayout";
import {
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type RefObject,
} from "react";
import type { ModelView } from "../components/ModelZoom";
import { Canvas, useFrame } from "@react-three/fiber";
import { MathUtils, PerspectiveCamera, TOUCH, Vector3 } from "three";
import { ContactShadows, OrbitControls } from "@react-three/drei";
import CameraRig, { type CameraView } from "./CameraRig";
import ExerciseModel, { type ModelBoundsInfo } from "./ExerciseModel";
import { playerPalette } from "../playerPalette";
import type { AnatomySelection } from "./anatomyMaterial";
import { MuscleGlow } from "./MuscleGlow";
import { usesAnatomyAtlas } from "../../../data/exerciseMedia";
import { getMuscleTone } from "../../dashboard/utils/dashboardUtils";
import { isQaClipFramingDisabled } from "./qaBridge";

// A second pointer must end the one-finger orbit before the pinch starts.
const rotateOnly = { ONE: TOUCH.ROTATE };
const orbitAndZoom = { ...rotateOnly, TWO: TOUCH.DOLLY_PAN };

// Conservative world-space bounds measured over the grounded clip. Split the
// body along Z so a wide elbow doesn't also expand the bounds at the feet.
function extents(boxes: number[][]) {
  return boxes.flatMap(([width, bottom, top, start, end]) =>
    [-width, width].flatMap((x) =>
      [bottom, top].flatMap((y) => [start, end].map((z) => new Vector3(x, y, z))),
    ),
  );
}

const pushUpExtents = extents([
  // half-width, low Y, high Y, near Z, far Z
  [0.42, -0.75, -0.31, -1.37, -1],
  [0.29, -0.74, 0.07, -1, 0],
  [0.29, -0.74, 0.17, 0, 0.25],
  [0.67, -0.74, 0.2, 0.25, 0.5],
  [0.57, -0.74, 0.29, 0.5, 0.75],
  [0.15, -0.64, 0.3, 0.75, 1],
  [0.11, -0.59, -0.01, 1, 1.08],
]);
const plankExtents = extents([
  [0.24, -0.74, -0.36, -1.15, -0.4],
  [0.31, -0.68, -0.22, -0.4, 0.7],
  [0.26, -0.74, -0.23, 0.7, 1.06],
]);
const lungeExtents = extents([
  [0.28, -0.74, 0.54, -0.64, 0.74],
  [0.42, -0.46, 1.04, -0.68, 0.4],
  [0.14, 0.68, 1.36, -0.62, 0.28],
]);

function ClipFraming({
  bounds,
  focused,
  viewRef,
}: {
  bounds: Vector3[];
  focused: boolean;
  viewRef?: RefObject<ModelView>;
}) {
  const point = useMemo(() => new Vector3(), []);
  const focusScale = useRef(1);
  useFrame(({ camera, size: { width, height } }, delta) => {
    if (!(camera instanceof PerspectiveCamera) || !width || !height) return;
    if (isQaClipFramingDisabled()) return;
    // Project the full repetition at unit zoom from the actual camera, including
    // the moving focus target. Pose changes alone never change the framing.
    camera.updateMatrixWorld();
    const focal = height / (2 * Math.tan(MathUtils.degToRad(camera.fov / 2)));
    let left = Infinity,
      right = -Infinity,
      bottom = Infinity,
      top = -Infinity;
    for (const corner of bounds) {
      point.copy(corner).applyMatrix4(camera.matrixWorldInverse);
      const scale = focal / Math.max(-point.z, camera.near);
      left = Math.min(left, point.x * scale);
      right = Math.max(right, point.x * scale);
      bottom = Math.min(bottom, point.y * scale);
      top = Math.max(top, point.y * scale);
    }

    // Leave space for both the selector and zoom controls on shorter screens.
    const insetTop = Math.min(46, height * 0.16);
    const insetBottom =
      bounds !== pushUpExtents ? Math.min(52, height * 0.24) : Math.min(32, height * 0.14);
    const fit = Math.min(
      1,
      (width * 0.92) / (right - left),
      (height - insetTop - insetBottom) / (top - bottom),
    );
    // Keep a small margin on every automatic focus view. Apply deliberate
    // magnification last so fitting never cancels a pinch or wheel gesture.
    focusScale.current = MathUtils.damp(
      focusScale.current,
      focused ? 1.06 : 1,
      14,
      Math.min(delta, 0.05),
    );
    const manual = viewRef?.current;
    const scale = manual?.scale ?? 1;
    const zoom = fit * focusScale.current * scale;
    const x = ((left + right) * zoom) / 2 + width * (manual?.x ?? 0);
    const y =
      -((top + bottom) * zoom + (insetTop - insetBottom) * scale) / 2 + height * (manual?.y ?? 0);
    const view = camera.view;
    if (
      view?.enabled &&
      view.fullWidth === width &&
      view.fullHeight === height &&
      Math.abs(camera.zoom - zoom) < 1e-5 &&
      Math.abs(view.offsetX - x) < 0.01 &&
      Math.abs(view.offsetY - y) < 0.01
    )
      return;
    camera.zoom = zoom;
    camera.setViewOffset(width, height, x, y, width, height);
  });
  return null;
}

export default function ExerciseScene({
  exercise,
  modelUrl = "/models/push-up.glb",
  groundContact = false,
  muscles = [],
  anatomy,
  viewRef,
  theme = "dark",
  playing,
  slow,
  speed = 1,
  loop = true,
  restartKey = 0,
  musclesVisible = true,
  cameraView = "front",
  onTimeline,
  autoRotate = false,
  resetCameraKey = 0,
  timelineSeek = null,
  selectedMuscle = null,
  isolationMode = false,
  autoTrack = false,
  onReady,
  onContextLost,
}: {
  exercise: string;
  modelUrl?: string | null;
  groundContact?: boolean;
  muscles?: string[];
  anatomy?: AnatomySelection;
  viewRef?: RefObject<ModelView>;
  theme?: "light" | "dark";
  playing: boolean;
  slow: boolean;
  speed?: number;
  loop?: boolean;
  restartKey?: number;
  musclesVisible?: boolean;
  cameraView?: CameraView;
  onTimeline?: (progress: number) => void;
  autoRotate?: boolean;
  resetCameraKey?: number;
  timelineSeek?: number | null;
  selectedMuscle?: string | null;
  isolationMode?: boolean;
  autoTrack?: boolean;
  onReady?: () => void;
  onContextLost?: () => void;
}) {
  const controls = useRef<ComponentRef<typeof OrbitControls> | null>(null);
  const atlas = usesAnatomyAtlas(modelUrl);
  const animeModel = modelUrl === "/models/push-up.anime.feather.glb" || atlas;
  const id = motionId(modelUrl);
  const bounds = useMemo(() => {
    const clip = clipLayout(modelUrl);
    if (!clip)
      return modelUrl === "/models/lunges.glb"
        ? lungeExtents
        : modelUrl === "/models/plank.glb"
          ? plankExtents
          : pushUpExtents;
    const margin =
      id &&
      [
        "bench-press",
        "bicep-curls",
        "tricep-extensions",
        "shoulder-press",
        "lateral-raises",
        "deadlifts",
      ].includes(id)
        ? 0.13
        : 0.025;
    const boxes = clip.slices.map(([x, y0, y1, z0, z1]) => [
      (x + margin) * bodyScale,
      floor + Math.max(0, y0 - margin) * bodyScale,
      floor + (y1 + margin) * bodyScale,
      (z0 - clip.center - margin) * bodyScale,
      (z1 - clip.center + margin) * bodyScale,
    ]);
    if (id === "chair-dips")
      boxes.push([
        0.66,
        floor,
        floor + 0.48,
        (-0.82 - clip.center) * bodyScale,
        (-0.46 - clip.center) * bodyScale,
      ]);
    if (id === "table-rows")
      boxes.push([
        0.54,
        floor,
        floor + 1.05,
        (-0.34 - clip.center) * bodyScale,
        (0.16 - clip.center) * bodyScale,
      ]);
    if (id === "pull-ups") boxes.push([0.7, 1.67, 1.75, -0.1, 0.1]);
    return extents(boxes);
  }, [modelUrl, id]);
  const [modelBounds, setModelBounds] = useState<ModelBoundsInfo | null>(null);

  const palette = playerPalette[theme];

  const activeTones = useMemo(() => {
    const list = (muscles || [])
      .map((muscle) => getMuscleTone(muscle))
      .filter((tone) => tone !== "neutral");
    return list.length ? [...new Set(list)] : ["chest", "shoulders", "arms", "core"];
  }, [muscles]);

  const cameraPositions: Record<CameraView, [number, number, number]> = {
    straight: [0, 0.18, 3.1],
    rear: [0, 0.18, -3.1],
    front: [1.95, 0.38, 2.35],
    back: [-1.95, 0.38, -2.35],
    left: [-2.65, 0.28, 0],
    right: [2.65, 0.28, 0],
  };

  useEffect(() => {
    // Only reset controls on explicit reset requests; view switches are choreographed by GSAP CameraRig.
    if (resetCameraKey > 0 && controls.current) controls.current.reset();
  }, [resetCameraKey]);

  return (
    <Canvas
      className="h-full w-full"
      camera={{ position: cameraPositions[cameraView] || cameraPositions.front, fov: 38 }}
      gl={{ alpha: true, antialias: true }}
      dpr={[1, id ? 1.5 : animeModel ? 2 : 1.5]}
      aria-label={`${exercise} 3D demonstration`}
      onCreated={({ gl, camera }) => {
        // Layer 1 carries the silhouette only. Keep it out of the ground shadow pass.
        if (animeModel) camera.layers.enable(1);
        gl.domElement.addEventListener("webglcontextlost", (event) => {
          // R3F releases the context after an old canvas has been removed.
          if (!gl.domElement.isConnected) return;
          event.preventDefault();
          onContextLost?.();
        });
      }}
    >
      <CameraRig
        exerciseKey={id || exercise}
        strideView={
          bounds === lungeExtents ||
          id === "lunges" ||
          id === "split-squats" ||
          id === "chair-dips" ||
          id === "deadlifts" ||
          id === "squats"
        }
        fitPushUp={animeModel}
        cameraView={cameraView}
        selectedMuscle={selectedMuscle}
        inspectionId={anatomy?.ids.at(-1)}
        autoTrack={autoTrack}
        modelBounds={modelBounds}
      />
      {animeModel && <ClipFraming bounds={bounds} focused={isolationMode} viewRef={viewRef} />}
      {atlas && musclesVisible && <MuscleGlow />}
      {/* The anatomical body uses a custom ShaderMaterial unaffected by Three.js lights,
          so balanced PBR fill + rim lights illuminate Bloodshot equipment without altering muscle colors. */}
      <hemisphereLight
        intensity={animeModel ? 1.15 : 1.35}
        color="#f3f6fb"
        groundColor={palette.gridSection}
      />
      <directionalLight position={[3, 5, 4]} intensity={animeModel ? 2.1 : 1.35} color="#fffcf7" />
      <directionalLight
        position={[-4, 2.6, -3]}
        intensity={animeModel ? 0.95 : 0.55}
        color="#d9e4f5"
      />
      <Suspense fallback={null}>
        <ExerciseModel
          exercise={exercise}
          modelUrl={modelUrl || undefined}
          groundContact={groundContact}
          muscles={muscles}
          anatomy={anatomy}
          activeTones={activeTones}
          playing={playing}
          slow={slow}
          speed={speed}
          loop={loop}
          restartKey={restartKey}
          musclesVisible={musclesVisible}
          onTimeline={onTimeline}
          timelineSeek={timelineSeek}
          selectedMuscle={selectedMuscle}
          isolationMode={isolationMode}
          theme={theme}
          palette={palette}
          onBounds={setModelBounds}
          onReady={onReady}
        />
      </Suspense>
      <ContactShadows
        resolution={animeModel ? 256 : 512}
        smooth={!animeModel}
        position={[0, -0.74, 0]}
        opacity={theme === "light" ? 0.36 : 0.62}
        scale={3.6}
        blur={2.4}
        far={1.6}
        color="#000000"
      />
      <OrbitControls
        ref={controls}
        target={[0, modelBounds && modelBounds.height > 0.9 ? modelBounds.centerY : -0.52, 0]}
        makeDefault
        enableDamping
        dampingFactor={0.1}
        enableZoom={!viewRef}
        touches={viewRef ? rotateOnly : orbitAndZoom}
        enablePan={false}
        enableRotate
        minDistance={2.0}
        maxDistance={modelBounds && modelBounds.height > 0.9 ? 6.8 : 5.2}
        autoRotate={autoRotate && !isolationMode}
        autoRotateSpeed={0.85}
      />
    </Canvas>
  );
}
