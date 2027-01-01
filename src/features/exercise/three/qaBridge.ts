import * as THREE from "three";
import { EXERCISE_EQUIPMENT } from "./equipmentRegistry";
import { motionId } from "./clipLayout";
import type { RigDiagnostics } from "./rig/proceduralLayer";

export const IS_QA_ENABLED = import.meta.env.DEV || import.meta.env.MODE === "qa";

export interface PrezivQaBridge {
  isReady: () => boolean;
  getExerciseId: () => string | null;
  getDuration: () => number;
  getPhase: () => number;
  setFrozen: (frozen: boolean) => void;
  seek: (phase: number) => RigDiagnostics | null;
  setCameraPreset: (preset: "default" | "front" | "side" | "rear" | "3/4") => void;
  setCustomCamera: (
    pos: [number, number, number],
    target: [number, number, number],
    zoom?: number,
    disableClipFraming?: boolean,
  ) => void;
  getTelemetry: () => QaTelemetry | null;
}

export interface QaTelemetry {
  exerciseId: string;
  modelUrl: string;
  duration: number;
  phase: number;
  camera: {
    position: [number, number, number];
    target: [number, number, number];
    zoom: number;
    fov: number;
  };
  bones: Record<string, [number, number, number]>;
  vertexBounds: Record<string, { min: [number, number, number]; max: [number, number, number] }>;
  equipment: Array<{
    name: string;
    min: [number, number, number];
    max: [number, number, number];
  }>;
  angles: Record<string, number>;
  diagnostics: RigDiagnostics | null;
  expectedEquipmentCount: number;
  loadedEquipmentCount: number;
  hasAnatomyMaterial: boolean;
}

interface QaSceneState {
  exerciseId: string | null;
  modelUrl: string;
  scene: THREE.Group | null;
  camera: THREE.Camera | null;
  controls: { target?: THREE.Vector3; update?: () => void } | null;
  r3fScene: THREE.Scene | null;
  duration: number;
  phase: number;
  frozen: boolean;
  disableClipFraming: boolean;
  seekImpl: ((phase: number) => RigDiagnostics | null) | null;
  setFrozenImpl: ((frozen: boolean) => void) | null;
  setCameraPresetImpl: ((preset: "default" | "front" | "side" | "rear" | "3/4") => void) | null;
  getDiagnosticsImpl: (() => RigDiagnostics | null) | null;
  cancelCameraTweenImpl: (() => void) | null;
}

const state: QaSceneState = {
  exerciseId: null,
  modelUrl: "",
  scene: null,
  camera: null,
  controls: null,
  r3fScene: null,
  duration: 0,
  phase: 0,
  frozen: false,
  disableClipFraming: false,
  seekImpl: null,
  setFrozenImpl: null,
  setCameraPresetImpl: null,
  getDiagnosticsImpl: null,
  cancelCameraTweenImpl: null,
};

export function isQaClipFramingDisabled(): boolean {
  return IS_QA_ENABLED && state.disableClipFraming;
}

export function isQaFrozen(): boolean {
  return IS_QA_ENABLED && state.frozen;
}

export function registerQaModel(opts: {
  modelUrl: string;
  scene: THREE.Group;
  duration: number;
  seek: (phase: number) => RigDiagnostics | null;
  setFrozen: (frozen: boolean) => void;
  getDiagnostics: () => RigDiagnostics | null;
}) {
  if (!IS_QA_ENABLED) return () => {};
  state.modelUrl = opts.modelUrl;
  state.exerciseId = motionId(opts.modelUrl) ?? null;
  state.scene = opts.scene;
  state.duration = opts.duration;
  state.seekImpl = opts.seek;
  state.setFrozenImpl = opts.setFrozen;
  state.getDiagnosticsImpl = opts.getDiagnostics;
  installGlobal();
  return () => {
    if (state.scene === opts.scene) {
      state.scene = null;
      state.seekImpl = null;
      state.setFrozenImpl = null;
      state.getDiagnosticsImpl = null;
      state.disableClipFraming = false;
      state.frozen = false;
    }
  };
}

export function registerQaCamera(opts: {
  camera: THREE.Camera;
  controls: { target?: THREE.Vector3; update?: () => void } | null;
  r3fScene: THREE.Scene;
  setCameraPreset: (preset: "default" | "front" | "side" | "rear" | "3/4") => void;
  cancelTween: () => void;
}) {
  if (!IS_QA_ENABLED) return () => {};
  state.camera = opts.camera;
  state.controls = opts.controls;
  state.r3fScene = opts.r3fScene;
  state.setCameraPresetImpl = opts.setCameraPreset;
  state.cancelCameraTweenImpl = opts.cancelTween;
  installGlobal();
  return () => {
    if (state.camera === opts.camera) {
      state.camera = null;
      state.controls = null;
      state.r3fScene = null;
      state.setCameraPresetImpl = null;
      state.cancelCameraTweenImpl = null;
    }
  };
}

function roundVec(v: THREE.Vector3): [number, number, number] {
  return [+v.x.toFixed(4), +v.y.toFixed(4), +v.z.toFixed(4)];
}

function countExpectedEquipment(id: string | null): number {
  if (!id) return 0;
  const cfg = EXERCISE_EQUIPMENT[id];
  if (!cfg) return 0;
  let count = 0;
  count += cfg.stationary?.length ?? 0;
  if (cfg.dumbbells) count += cfg.dumbbells.sides.length;
  if (cfg.barbell) count += 1;
  if (cfg.legacySupport) count += 1;
  return count;
}

function collectLoadedEquipment(r3fScene: THREE.Scene | null): THREE.Object3D[] {
  if (!r3fScene) return [];
  const found: THREE.Object3D[] = [];
  const seenRoots = new Set<string>();
  r3fScene.traverse((obj) => {
    if (!obj.userData?.isGymEquipment) return;
    if (
      obj.name.startsWith("equipment:") ||
      obj.name.startsWith("dumbbell_") ||
      obj.name === "barbell_sync_root" ||
      obj.name === "Exercise support"
    ) {
      const key = `${obj.uuid}`;
      if (!seenRoots.has(key)) {
        seenRoots.add(key);
        found.push(obj);
      }
    }
  });
  return found;
}

const VERTEX_GROUPS: Record<string, string[]> = {
  leftPalm: ["LeftHand"],
  rightPalm: ["RightHand"],
  leftFingers: [
    "LeftHandThumb1",
    "LeftHandThumb2",
    "LeftHandThumb3",
    "LeftHandIndex1",
    "LeftHandIndex2",
    "LeftHandIndex3",
    "LeftHandMiddle1",
    "LeftHandMiddle2",
    "LeftHandMiddle3",
    "LeftHandRing1",
    "LeftHandRing2",
    "LeftHandRing3",
    "LeftHandPinky1",
    "LeftHandPinky2",
    "LeftHandPinky3",
  ],
  rightFingers: [
    "RightHandThumb1",
    "RightHandThumb2",
    "RightHandThumb3",
    "RightHandIndex1",
    "RightHandIndex2",
    "RightHandIndex3",
    "RightHandMiddle1",
    "RightHandMiddle2",
    "RightHandMiddle3",
    "RightHandRing1",
    "RightHandRing2",
    "RightHandRing3",
    "RightHandPinky1",
    "RightHandPinky2",
    "RightHandPinky3",
  ],
  leftFoot: ["LeftFoot"],
  rightFoot: ["RightFoot"],
  leftToe: ["LeftToeBase"],
  rightToe: ["RightToeBase"],
  hips: ["Hips"],
  back: ["Spine", "Spine1", "Spine2"],
  head: ["Head"],
  leftElbow: ["LeftForeArm"],
  rightElbow: ["RightForeArm"],
};

const vertexCache = new WeakMap<
  THREE.SkinnedMesh,
  {
    pts: Float32Array;
    idx: Uint16Array;
    wts: Float32Array;
    groups: Record<string, number[]>;
  }
>();

function getVertexCache(mesh: THREE.SkinnedMesh) {
  let cached = vertexCache.get(mesh);
  if (cached) return cached;
  const attrs = mesh.geometry.attributes;
  const N = attrs.position.count;
  const pts = new Float32Array(N * 3);
  const idx = new Uint16Array(N * 4);
  const wts = new Float32Array(N * 4);
  const bones = mesh.skeleton.bones;
  const tmp = new THREE.Vector3();
  const byBone: Record<string, number[]> = {};
  for (let i = 0; i < N; i += 1) {
    tmp
      .fromBufferAttribute(attrs.position, i)
      .applyMatrix4(mesh.bindMatrix)
      .toArray(pts, i * 3);
    for (let k = 0; k < 4; k += 1) {
      idx[i * 4 + k] = attrs.skinIndex.getComponent(i, k) * 16;
      wts[i * 4 + k] = attrs.skinWeight.getComponent(i, k);
    }
    const bName = bones[idx[i * 4] / 16]?.name.replace("mixamorig", "") ?? "";
    (byBone[bName] ??= []).push(i);
  }
  const groups: Record<string, number[]> = {};
  for (const [gName, boneNames] of Object.entries(VERTEX_GROUPS)) {
    const indices: number[] = [];
    for (const bn of boneNames) {
      const list = byBone[bn];
      if (list) indices.push(...list);
    }
    groups[gName] = indices;
  }
  cached = { pts, idx, wts, groups };
  vertexCache.set(mesh, cached);
  return cached;
}

function buildTelemetry(): QaTelemetry | null {
  if (!state.scene || !state.camera || !state.r3fScene) return null;
  state.r3fScene.updateMatrixWorld(true);
  const skinned = state.scene.getObjectByProperty("isSkinnedMesh", true) as
    THREE.SkinnedMesh | undefined;
  if (!skinned) return null;
  skinned.skeleton.update();

  const bones: Record<string, [number, number, number]> = {};
  const byName = new Map<string, THREE.Bone>();
  const tmp = new THREE.Vector3();
  for (const b of skinned.skeleton.bones) {
    const clean = b.name.replace("mixamorig", "");
    byName.set(clean, b);
    if (
      /^(Hips|Spine2|Neck|Head|(Left|Right)(Shoulder|Arm|ForeArm|Hand|HandMiddle1|UpLeg|Leg|Foot|ToeBase))$/.test(
        clean,
      )
    ) {
      b.getWorldPosition(tmp);
      bones[clean] = roundVec(tmp);
    }
  }

  const angles: Record<string, number> = {};
  const angleBetween = (a?: THREE.Bone, b?: THREE.Bone, c?: THREE.Bone) => {
    if (!a || !b || !c) return 0;
    const pA = a.getWorldPosition(new THREE.Vector3());
    const pB = b.getWorldPosition(new THREE.Vector3());
    const pC = c.getWorldPosition(new THREE.Vector3());
    const v1 = pB.clone().sub(pA).normalize();
    const v2 = pC.clone().sub(pB).normalize();
    return +THREE.MathUtils.radToDeg(v1.angleTo(v2)).toFixed(1);
  };
  for (const side of ["Left", "Right"]) {
    angles[`${side}ElbowBend`] = angleBetween(
      byName.get(`${side}Arm`),
      byName.get(`${side}ForeArm`),
      byName.get(`${side}Hand`),
    );
    angles[`${side}WristBend`] = angleBetween(
      byName.get(`${side}ForeArm`),
      byName.get(`${side}Hand`),
      byName.get(`${side}HandMiddle1`),
    );
    angles[`${side}KneeBend`] = angleBetween(
      byName.get(`${side}UpLeg`),
      byName.get(`${side}Leg`),
      byName.get(`${side}Foot`),
    );
  }

  const cache = getVertexCache(skinned);
  const m = skinned.skeleton.boneMatrices!;
  const vertexBounds: QaTelemetry["vertexBounds"] = {};
  for (const [gName, list] of Object.entries(cache.groups)) {
    let mnX = Infinity,
      mnY = Infinity,
      mnZ = Infinity;
    let mxX = -Infinity,
      mxY = -Infinity,
      mxZ = -Infinity;
    for (let k = 0; k < list.length; k += 1) {
      const i = list[k];
      const x = cache.pts[i * 3];
      const y = cache.pts[i * 3 + 1];
      const z = cache.pts[i * 3 + 2];
      let lx = 0,
        ly = 0,
        lz = 0;
      for (let j = i * 4; j < i * 4 + 4; j += 1) {
        const w = cache.wts[j];
        if (!w) continue;
        const n = cache.idx[j];
        lx += w * (m[n] * x + m[n + 4] * y + m[n + 8] * z + m[n + 12]);
        ly += w * (m[n + 1] * x + m[n + 5] * y + m[n + 9] * z + m[n + 13]);
        lz += w * (m[n + 2] * x + m[n + 6] * y + m[n + 10] * z + m[n + 14]);
      }
      const wx = lx;
      const wy = ly;
      const wz = lz;
      if (wx < mnX) mnX = wx;
      if (wx > mxX) mxX = wx;
      if (wy < mnY) mnY = wy;
      if (wy > mxY) mxY = wy;
      if (wz < mnZ) mnZ = wz;
      if (wz > mxZ) mxZ = wz;
    }
    if (Number.isFinite(mnX)) {
      vertexBounds[gName] = {
        min: [+mnX.toFixed(4), +mnY.toFixed(4), +mnZ.toFixed(4)],
        max: [+mxX.toFixed(4), +mxY.toFixed(4), +mxZ.toFixed(4)],
      };
    }
  }

  const eqObjects = collectLoadedEquipment(state.r3fScene);
  const equipment = eqObjects.map((obj) => {
    const box = new THREE.Box3().setFromObject(obj);
    return {
      name: obj.name,
      min: roundVec(box.min),
      max: roundVec(box.max),
    };
  });

  const persp = state.camera as THREE.PerspectiveCamera;
  const tgt = state.controls?.target ?? new THREE.Vector3();
  const hasAnatomyMaterial =
    skinned.material instanceof THREE.ShaderMaterial && Boolean(skinned.material.uniforms?.colors);

  return {
    exerciseId: state.exerciseId ?? "",
    modelUrl: state.modelUrl,
    duration: state.duration,
    phase: state.phase,
    camera: {
      position: roundVec(persp.position),
      target: roundVec(tgt),
      zoom: +persp.zoom.toFixed(4),
      fov: +persp.fov.toFixed(2),
    },
    bones,
    vertexBounds,
    equipment,
    angles,
    diagnostics: state.getDiagnosticsImpl?.() ?? null,
    expectedEquipmentCount: countExpectedEquipment(state.exerciseId),
    loadedEquipmentCount: eqObjects.length,
    hasAnatomyMaterial,
  };
}

function installGlobal() {
  if (!IS_QA_ENABLED || typeof window === "undefined") return;
  const bridge: PrezivQaBridge = {
    isReady() {
      if (!state.scene || !state.camera || !state.r3fScene || !state.seekImpl) return false;
      const skinned = state.scene.getObjectByProperty("isSkinnedMesh", true) as
        THREE.SkinnedMesh | undefined;
      if (!skinned) return false;
      const expected = countExpectedEquipment(state.exerciseId);
      const loaded = collectLoadedEquipment(state.r3fScene).length;
      if (loaded < expected) return false;
      return true;
    },
    getExerciseId: () => state.exerciseId,
    getDuration: () => state.duration,
    getPhase: () => state.phase,
    setFrozen(frozen: boolean) {
      state.frozen = frozen;
      state.setFrozenImpl?.(frozen);
    },
    seek(phase: number) {
      const clamped = THREE.MathUtils.clamp(phase, 0, 1);
      state.phase = clamped;
      return state.seekImpl?.(clamped) ?? null;
    },
    setCameraPreset(preset) {
      state.disableClipFraming = false;
      state.cancelCameraTweenImpl?.();
      state.setCameraPresetImpl?.(preset);
    },
    setCustomCamera(pos, target, zoom = 1, disableClipFraming = true) {
      state.disableClipFraming = disableClipFraming;
      state.cancelCameraTweenImpl?.();
      const cam = state.camera as THREE.PerspectiveCamera | null;
      if (!cam) return;
      cam.position.set(pos[0], pos[1], pos[2]);
      if (disableClipFraming) {
        cam.zoom = zoom;
        cam.clearViewOffset();
        cam.updateProjectionMatrix();
      }
      if (state.controls?.target) {
        state.controls.target.set(target[0], target[1], target[2]);
        state.controls.update?.();
      } else {
        cam.lookAt(target[0], target[1], target[2]);
      }
    },
    getTelemetry: buildTelemetry,
  };
  (window as Window & { __PREZIV_QA__?: PrezivQaBridge }).__PREZIV_QA__ = bridge;
}
