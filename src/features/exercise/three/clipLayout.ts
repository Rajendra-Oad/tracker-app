import bounds from "../../../data/clipBounds.json";

export function motionId(url?: string | null) {
  const id = url?.match(/^\/models\/motions\/(?:v2\/)?([a-z-]+)\.glb/)?.[1];
  return id && Object.hasOwn(bounds, id) ? (id as keyof typeof bounds) : undefined;
}

export function isV2Motion(url?: string | null) {
  return Boolean(url?.startsWith("/models/motions/v2/"));
}

export const floor = -0.74;
export const bodyScale = 1.1;
export function clipLayout(url?: string | null) {
  const id = motionId(url);
  return id ? bounds[id] : undefined;
}
