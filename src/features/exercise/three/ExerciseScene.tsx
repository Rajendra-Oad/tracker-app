import { Suspense, useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { Canvas } from "@react-three/fiber";
import { ContactShadows, OrbitControls } from "@react-three/drei";
import CameraRig, { type CameraView } from "./CameraRig";
import ExerciseModel, { type ModelBoundsInfo, type ScenePalette } from "./ExerciseModel";
import { getMuscleTone } from "../../dashboard/utils/dashboardUtils";

export default function ExerciseScene({
  exercise,
  modelUrl = "/models/push-up.glb",
  groundContact = false,
  muscles = [],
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
  const [modelBounds, setModelBounds] = useState<ModelBoundsInfo | null>(null);

  const palette: ScenePalette = useMemo(
    () =>
      theme === "light"
        ? {
            chest: "#dc2626",
            shoulders: "#d97706",
            arms: "#7c3aed",
            core: "#0891b2",
            back: "#2563eb",
            legs: "#16a34a",
            neutral: "#c4c7ce",
            gridSection: "#737373",
          }
        : {
            chest: "#ef4444",
            shoulders: "#f59e0b",
            arms: "#8b5cf6",
            core: "#06b6d4",
            back: "#3b82f6",
            legs: "#22c55e",
            neutral: "#52525b",
            gridSection: "#737373",
          },
    [theme],
  );

  const activeTones = useMemo(() => {
    const list = (muscles || [])
      .map((muscle) => getMuscleTone(muscle))
      .filter((tone) => tone !== "neutral");
    return list.length ? [...new Set(list)] : ["chest", "shoulders", "arms", "core"];
  }, [muscles]);

  const cameraPositions: Record<CameraView, [number, number, number]> = {
    front: [1.95, 0.38, 2.35],
    back: [-1.95, 0.38, -2.35],
    left: [-2.65, 0.28, 0],
    right: [2.65, 0.28, 0],
  };

  useEffect(() => {
    if (controls.current) controls.current.reset();
  }, [cameraView, resetCameraKey]);

  return (
    <Canvas
      className="h-full w-full"
      camera={{ position: cameraPositions[cameraView] || cameraPositions.front, fov: 38 }}
      gl={{ alpha: true, antialias: true }}
      dpr={[1, 1.5]}
      aria-label={`${exercise} 3D demonstration`}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener("webglcontextlost", (event) => {
          event.preventDefault();
          onContextLost?.();
        });
      }}
    >
      <CameraRig
        cameraView={cameraView}
        selectedMuscle={selectedMuscle}
        autoTrack={autoTrack}
        modelBounds={modelBounds}
      />
      <hemisphereLight intensity={1.35} groundColor={palette.gridSection} />
      <directionalLight position={[3, 5, 4]} intensity={1.35} />
      <directionalLight position={[-4, 2, -3]} intensity={0.55} color="#ffffff" />
      <Suspense fallback={null}>
        <ExerciseModel
          exercise={exercise}
          modelUrl={modelUrl || undefined}
          groundContact={groundContact}
          muscles={muscles}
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
          palette={palette}
          onBounds={setModelBounds}
          onReady={onReady}
        />
      </Suspense>
      <ContactShadows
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
