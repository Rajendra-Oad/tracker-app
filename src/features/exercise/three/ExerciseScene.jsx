import { Suspense, useEffect, useMemo, useRef } from "react";
import { Canvas } from "@react-three/fiber";
import { ContactShadows, OrbitControls } from "@react-three/drei";
import CameraRig from "./CameraRig";
import ExerciseModel from "./ExerciseModel";

export default function ExerciseScene({ exercise, theme = "dark", playing, slow, speed = 1, loop = true, restartKey = 0, musclesVisible = true, cameraView = "front", onTimeline, autoRotate = false, resetCameraKey = 0, timelineSeek = null, selectedMuscle = null, isolationMode = false, autoTrack = false }) {
  const controls = useRef();
  const palette = useMemo(() => theme === "light" ? { primary: "#404040", secondary: "#737373", stabilizing: "#a3a3a3", neutral: "#d4d4d4", gridSection: "#737373" } : { primary: "#f5f5f5", secondary: "#a3a3a3", stabilizing: "#525252", neutral: "#737373", gridSection: "#737373" }, [theme]);
  const cameraPositions = { front: [1.65, 0.35, 2.05], back: [-1.65, 0.35, -2.05], left: [-2.35, 0.25, 0], right: [2.35, 0.25, 0] };
  useEffect(() => { if (controls.current) controls.current.reset(); }, [cameraView, resetCameraKey]);
  return <Canvas className="h-full w-full" camera={{ position: cameraPositions[cameraView] || cameraPositions.front, fov: 36 }} gl={{ alpha: true, antialias: true }} dpr={[1, 2]} aria-label={`${exercise} 3D demonstration`}>
    <CameraRig cameraView={cameraView} selectedMuscle={selectedMuscle} autoTrack={autoTrack} />
    <hemisphereLight intensity={1.2} groundColor={palette.gridSection} />
    <directionalLight position={[3, 5, 4]} intensity={1.3} />
    <directionalLight position={[-4, 2, -3]} intensity={0.5} color="#ffffff" />
    <Suspense fallback={null}><ExerciseModel exercise={exercise} playing={playing} slow={slow} speed={speed} loop={loop} restartKey={restartKey} musclesVisible={musclesVisible} onTimeline={onTimeline} timelineSeek={timelineSeek} selectedMuscle={selectedMuscle} isolationMode={isolationMode} palette={palette} /></Suspense>
    <ContactShadows position={[0, -0.74, 0]} opacity={theme === "light" ? 0.36 : 0.62} scale={3.6} blur={2.4} far={1.6} color="#000000" />
    <OrbitControls ref={controls} target={[0, -0.46, 0]} makeDefault enablePan={false} enableRotate minDistance={1.9} maxDistance={5.0} autoRotate={autoRotate} autoRotateSpeed={0.85} />
  </Canvas>;
}

