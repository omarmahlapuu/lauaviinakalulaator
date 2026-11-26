import type { BottleSize } from "../types";

export type BottleAsset = { url: string; format: "fbx" | "glb" };

// Normalize the supplied model once, then scale its parent for each bottle volume.
export const bottleAsset: BottleAsset = {
    url: `${import.meta.env.BASE_URL}models/laua-viin.glb`,
    format: "glb",
};
export const bottleScale = (size: BottleSize) => Math.cbrt(size / 0.7);
export const formatSize = (size: BottleSize) => `${size.toFixed(1).replace(".", ",")} L`;
