import { describe, it, expect } from "vitest";
import { Color, ShaderMaterial, SkinnedMesh, Texture } from "three";
import rows from "../../../../data/pushUpAnatomy.json";
import { EXERCISES } from "../../../../data/training";
import { computeMuscleShares } from "../../../workout/utils/workoutSession";
import { anatomyColor } from "../../anatomyPalette";
import { installAnatomyMaterial, muscleStrength } from "../anatomyMaterial";
import { resolveMuscleRegions } from "../muscleMapping";

describe("Push-up anatomical isolation", () => {
  const available = rows.filter((row) => row.faces);
  const exercise = EXERCISES.find((e) => e.id === "push-ups")!;
  const options = {
    ids: [] as number[],
    primary: exercise.primary.map((item) => item.name),
    secondary: exercise.secondary.map((item) => item.name),
    stabilizers: exercise.stabilizers.map((item) => item.name),
  };
  it("uses a distinct color for each group in the push-up legend", () => {
    const groups = ["chest", "triceps", "shoulders", "core"];
    expect(new Set(groups.map(anatomyColor)).size).toBe(groups.length);
  });
  it("retains the same swatch for each inspected region in both themes", () => {
    const mesh = new SkinnedMesh();
    const material = installAnatomyMaterial(mesh, new Texture());
    const colors = (mesh.material as ShaderMaterial).uniforms.colors.value;
    for (const theme of ["dark", "light"] as const) {
      material.setTheme(theme);
      for (const row of available) {
        material.highlight(new Set(), true, true, { ...options, ids: [row.id] });
        const { x, y, z, w } = colors[row.id];
        expect(w).toBe(1);
        expect(new Color(x, y, z).getHexString()).toBe(
          anatomyColor(row.parent).slice(1).toLowerCase(),
        );
      }
    }
    material.dispose();
  });
  it("selects only the requested side for each exposed region", () => {
    expect(rows.map((row) => row.id)).toEqual(Array.from({ length: 70 }, (_, i) => i + 1));
    for (const row of available) {
      const ids = [row.id];
      expect(rows.filter((r) => muscleStrength(r, new Set(), true, { ...options, ids }))).toEqual([
        row,
      ]);
    }
  });
  it("combines independent sides and respects the existing tags", () => {
    const selected = (tags: string[], ids: number[] = []) =>
      rows
        .filter((r) => muscleStrength(r, resolveMuscleRegions(tags), true, { ...options, ids }))
        .map((r) => r.id);
    expect(selected(["Chest"])).toEqual([1, 2]);
    expect(selected(["Front shoulders"])).toEqual([3, 4]);
    expect(selected(["Triceps"])).toEqual([9, 10]);
    expect(selected(["Core"])).toEqual([35, 36, 37, 38, 39, 40]);
    expect(selected([], [1, 10])).toEqual([1, 10]);
    expect(selected([], [31, 32])).toEqual([]);
  });
  it("uses recorded primary and secondary names without adding deep labels", () => {
    expect(muscleStrength(rows[0], new Set(), false, options)).toBe(1);
    expect(muscleStrength(rows[38], new Set(), false, options)).toBe(0.42);
    expect(rows.some((row) => row.anatomicalName === "Pectoralis minor")).toBe(false);
  });
  it("reserves the strongest tint for the three primary pairs", () => {
    const active = resolveMuscleRegions(exercise.muscles);
    const at = (strength: number) =>
      rows
        .filter((row) => muscleStrength(row, active, false, options) === strength)
        .map((row) => row.id);
    expect(at(1)).toEqual([1, 2, 3, 4, 9, 10]);
    expect(at(0.42)).toEqual([39, 40]);
    expect(at(0.16)).toEqual([35, 36, 37, 38]);
    expect(at(0)).toHaveLength(rows.length - 12);
  });
  it("keeps normalized group shares separate from projection confidence and tint", () => {
    const shares = computeMuscleShares(exercise);
    expect(shares.map(({ muscle, raw, pct }) => [muscle, raw, pct])).toEqual([
      ["Chest", 95, 32],
      ["Triceps", 85, 28],
      ["Front shoulders", 75, 25],
      ["Core", 45, 15],
    ]);
    expect(shares.reduce((sum, item) => sum + item.pct, 0)).toBe(100);
  });
});
