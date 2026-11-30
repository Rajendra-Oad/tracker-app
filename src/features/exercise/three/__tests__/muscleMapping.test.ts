import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  blendVertexRegionColor,
  classifyVertexRegion,
  computeVertexRegionWeights,
  resolveMuscleRegions,
  resolveNamedMuscleRegion,
  resolveRegionDisplayTone,
  type AnatomyFrame,
  type MuscleRegion,
} from "../muscleMapping";

function createTestFrame(): AnatomyFrame {
  const centroids = new Map([
    ["mixamorigleftarm", new THREE.Vector3(0.28, 0.04, 0.4)],
    ["mixamorigleftshoulder", new THREE.Vector3(0.17, 0.06, 0.59)],
    ["mixamorigleftforearm", new THREE.Vector3(0.42, 0.01, 0.19)],
    ["mixamorigspine2", new THREE.Vector3(0, 0.01, 0.56)],
    ["mixamorigspine1", new THREE.Vector3(0, -0.01, 0.38)],
  ]);
  return {
    primaryBoneIndices: new Int16Array(0),
    upAxis: new THREE.Vector3(0, 0, 1),
    frontAxis: new THREE.Vector3(0, -1, 0),
    leftAxis: new THREE.Vector3(1, 0, 0),
    boneCentroids: centroids,
    torso: {
      center: new THREE.Vector3(0, -0.01, 0.38),
      minUp: -0.38,
      maxUp: 0.30,
      halfWidth: 0.20,
    },
    armBounds: {
      left: {
        origin: new THREE.Vector3(0.28, 0.04, 0.4),
        dir: new THREE.Vector3(0.25, -0.05, -0.4).normalize(),
        minT: -0.18,
        maxT: 0.18,
      },
      right: { origin: null, dir: null, minT: 0, maxT: 1 },
    },
  };
}

describe("muscleMapping", () => {
  it("resolves specific muscle labels without conflating forearms and triceps", () => {
    const pushUpRegions = resolveMuscleRegions(["Chest", "Triceps", "Front shoulders", "Core"]);
    expect([...pushUpRegions]).toEqual(["chest", "triceps", "shoulders", "core"]);
    expect(pushUpRegions.has("forearms")).toBe(false);
    expect(pushUpRegions.has("biceps")).toBe(false);

    expect(resolveNamedMuscleRegion("Triceps_Brachii")).toBe("triceps");
    expect(resolveNamedMuscleRegion("Pectoralis_Major")).toBe("chest");
    expect(resolveNamedMuscleRegion("Skin_Base")).toBeNull();
  });

  it("separates triceps, biceps, forearms, chest, and back anatomically", () => {
    const frame = createTestFrame();

    expect(
      classifyVertexRegion(
        "mixamorigleftarm",
        new THREE.Vector3(0.28, 0.09, 0.4),
        new THREE.Vector3(0, 1, 0), // posterior normal (+Y when frontAxis is -Y)
        frame,
      ),
    ).toBe("triceps");

    expect(
      classifyVertexRegion(
        "mixamorigleftarm",
        new THREE.Vector3(0.28, -0.03, 0.4),
        new THREE.Vector3(0, -1, 0), // anterior normal
        frame,
      ),
    ).toBe("biceps");

    expect(
      classifyVertexRegion(
        "mixamorigleftforearm",
        new THREE.Vector3(0.42, 0.01, 0.19),
        new THREE.Vector3(0, 1, 0),
        frame,
      ),
    ).toBe("forearms");

    expect(
      classifyVertexRegion(
        "mixamorigspine2",
        new THREE.Vector3(0, -0.08, 0.56),
        new THREE.Vector3(0, -1, 0),
        frame,
      ),
    ).toBe("chest");

    expect(
      classifyVertexRegion(
        "mixamorigspine2",
        new THREE.Vector3(0, 0.11, 0.56),
        new THREE.Vector3(0, 1, 0),
        frame,
      ),
    ).toBe("back");
  });

  it("isolates a tapped muscle and dims unrelated regions", () => {
    const activeRegions = resolveMuscleRegions(["Chest", "Triceps", "Front shoulders", "Core"]);
    const selectedRegions = resolveMuscleRegions(["Triceps"]);
    const fallbackActiveTones = new Set(["chest", "arms", "shoulders", "core"]);

    expect(
      resolveRegionDisplayTone({
        region: "triceps",
        musclesVisible: true,
        activeRegions,
        selectedRegions,
        isolationMode: true,
        fallbackActiveTones,
      }),
    ).toEqual({ tone: "arms", dimmed: false });

    expect(
      resolveRegionDisplayTone({
        region: "chest",
        musclesVisible: true,
        activeRegions,
        selectedRegions,
        isolationMode: true,
        fallbackActiveTones,
      }),
    ).toEqual({ tone: "neutral", dimmed: true });

    expect(
      resolveRegionDisplayTone({
        region: "forearms",
        musclesVisible: true,
        activeRegions,
        selectedRegions: new Set<MuscleRegion>(),
        isolationMode: false,
        fallbackActiveTones,
      }),
    ).toEqual({ tone: "neutral", dimmed: false });
  });

  it("produces smooth feathered gradients and a V-tapered core contour", () => {
    const frame = createTestFrame();
    const borderWeights = computeVertexRegionWeights(
      ["mixamorigleftarm"],
      [0, 0, 0, 0],
      [1, 0, 0, 0],
      new THREE.Vector3(0.28, 0.05, 0.4),
      new THREE.Vector3(0.85, 0.15, 0).normalize(),
      frame,
    );
    expect(borderWeights.triceps).toBeGreaterThan(0);
    expect(borderWeights.triceps).toBeLessThan(1);

    // Lower torso side vertex vs center lower-ab vertex shows V-taper narrowing toward hips.
    const lowerCenter = computeVertexRegionWeights(
      ["mixamorigspine1"],
      [0, 0, 0, 0],
      [1, 0, 0, 0],
      new THREE.Vector3(0.02, -0.1, 0.18),
      new THREE.Vector3(0, -1, 0),
      frame,
    );
    const lowerSide = computeVertexRegionWeights(
      ["mixamorigspine1"],
      [0, 0, 0, 0],
      [1, 0, 0, 0],
      new THREE.Vector3(0.14, -0.1, 0.18),
      new THREE.Vector3(0, -1, 0),
      frame,
    );
    expect(lowerCenter.core).toBeGreaterThan(lowerSide.core);

    const out = new THREE.Color();
    const toneColors = {
      chest: new THREE.Color("#ef4444"),
      arms: new THREE.Color("#8b5cf6"),
      shoulders: new THREE.Color("#f59e0b"),
      core: new THREE.Color("#06b6d4"),
      back: new THREE.Color("#3b82f6"),
      legs: new THREE.Color("#22c55e"),
      neutral: new THREE.Color("#52525b"),
    };
    blendVertexRegionColor({
      regionWeights: borderWeights,
      musclesVisible: true,
      activeRegions: resolveMuscleRegions(["Triceps"]),
      selectedRegions: new Set<MuscleRegion>(),
      isolationMode: false,
      fallbackActiveTones: new Set(["arms"]),
      toneColors,
      baseNeutralColor: toneColors.neutral,
      outColor: out,
    });
    // Blended color sits smoothly between neutral gray and arms violet.
    expect(out.r).toBeGreaterThan(toneColors.neutral.r);
    expect(out.b).toBeGreaterThan(toneColors.neutral.b);
    expect(out.b).toBeLessThan(toneColors.arms.b);
  });
});
