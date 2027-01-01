// Theme-independent sRGB swatches for the atlas and workout legend.
export const ANATOMY_PALETTE = {
  chest: "#EC65A7",
  triceps: "#25E7A4",
  biceps: "#3E76ED",
  forearms: "#16B7B1",
  shoulders: "#FFAA65",
  core: "#8ACA25",
  back: "#864BEB",
  glutes: "#ECBC1D",
  quads: "#DB4A4A",
  hamstrings: "#EE8035",
  calves: "#44B6E8",
  neutral: "#ADAFB2",
};

const regionColors = {
  ...ANATOMY_PALETTE,
  adductors: ANATOMY_PALETTE.hamstrings,
  shin: ANATOMY_PALETTE.calves,
  hip: ANATOMY_PALETTE.glutes,
};

export function anatomyColor(parent: string) {
  return regionColors[parent as keyof typeof regionColors] ?? ANATOMY_PALETTE.neutral;
}
