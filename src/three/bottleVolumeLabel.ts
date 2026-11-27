import * as THREE from "three";
import type { BottleSize } from "../types";

type Point = { x: number; y: number };
type Triangle = [Point, Point, Point];
type Mapping = { source: Triangle; destination: Triangle };
type LabelMaps = Pick<THREE.MeshStandardMaterial, "map" | "normalMap" | "roughnessMap" | "metalnessMap">;
export type VolumeLabel = ReturnType<typeof createBottleVolumeLabel>;
export const volumeLabelText = (size: BottleSize) => size === 1 ? "1 L" : `${size.toFixed(1)} L`;

// The supplied GLB's lower-right volume print, in its original bottle coordinates.
const region = { left: 0.46, right: 0.96, top: -0.681, bottom: -0.737 };
const patchWidth = 256, patchHeight = 96;

export function labelTriangleTransform(source: Triangle, destination: Triangle): [number, number, number, number, number, number] | null {
    const [p, q, r] = source, [a, b, c] = destination;
    const determinant = (q.x - p.x) * (r.y - p.y) - (r.x - p.x) * (q.y - p.y);
    if (Math.abs(determinant) < 1e-9) return null;
    const xx = ((b.x - a.x) * (r.y - p.y) - (c.x - a.x) * (q.y - p.y)) / determinant;
    const xy = ((c.x - a.x) * (q.x - p.x) - (b.x - a.x) * (r.x - p.x)) / determinant;
    const yx = ((b.y - a.y) * (r.y - p.y) - (c.y - a.y) * (q.y - p.y)) / determinant;
    const yy = ((c.y - a.y) * (q.x - p.x) - (b.y - a.y) * (r.x - p.x)) / determinant;
    return [xx, yx, xy, yy, a.x - xx * p.x - xy * p.y, a.y - yx * p.x - yy * p.y];
}

export function volumeLabelMappings(mesh: THREE.Mesh): Mapping[] {
    const position = mesh.geometry.getAttribute("position"), uv = mesh.geometry.getAttribute("uv"), index = mesh.geometry.index;
    if (!position || !uv) return [];
    const mappings: Mapping[] = [], point = new THREE.Vector3();
    const count = index?.count ?? position.count;
    for (let i = 0; i < count; i += 3) {
        const source: Point[] = [], destination: Point[] = [];
        for (let j = 0; j < 3; j++) {
            const vertex = index ? index.getX(i + j) : i + j;
            point.fromBufferAttribute(position, vertex).applyMatrix4(mesh.matrixWorld);
            const angle = Math.atan2(point.x, point.z);
            source.push({ x: (angle - region.left) / (region.right - region.left) * patchWidth, y: (region.top - point.y) / (region.top - region.bottom) * patchHeight });
            destination.push({ x: uv.getX(vertex), y: uv.getY(vertex) });
        }
        if (Math.max(...source.map(p => p.x)) < 0 || Math.min(...source.map(p => p.x)) > patchWidth || Math.max(...source.map(p => p.y)) < 0 || Math.min(...source.map(p => p.y)) > patchHeight) continue;
        if (source.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y))) continue;
        // Avoid projecting triangles across the cylinder's back-facing angle seam.
        if (Math.max(...source.map(p => p.x)) - Math.min(...source.map(p => p.x)) > patchWidth * 2) continue;
        mappings.push({ source: source as Triangle, destination: destination as Triangle });
    }
    return mappings;
}

export function createBottleVolumeLabel(object: THREE.Object3D) {
    object.updateMatrixWorld(true);
    const body = object.getObjectByName("LauaViinBody");
    if (!(body instanceof THREE.Mesh)) return null;
    const material = (Array.isArray(body.material) ? body.material[0] : body.material) as THREE.MeshStandardMaterial;
    const original = material.map;
    const image = original?.image as (CanvasImageSource & { width: number; height: number }) | undefined;
    if (!original || !image?.width || !image.height) return null;
    const originalMaps: LabelMaps = { map: original, normalMap: material.normalMap, roughnessMap: material.roughnessMap, metalnessMap: material.metalnessMap };
    const mappings = volumeLabelMappings(body);
    if (!mappings.length) return null;
    const { width, height } = image;
    const base = document.createElement("canvas"); base.width = base.height = 1;
    const baseContext = base.getContext("2d", { willReadFrequently: true });
    if (!baseContext) return null;
    baseContext.drawImage(image, Math.round(width * 360 / 2048), Math.round(height * 1210 / 2048), 1, 1, 0, 0, 1, 1);
    const red = baseContext.getImageData(0, 0, 1, 1).data;
    const textures = new Map<BottleSize, THREE.Texture>([[0.5, original]]);
    const materials = new Map<THREE.MeshStandardMaterial, LabelMaps>();
    const surfaceTextures = new Map<THREE.Texture, THREE.Texture>();
    let current: BottleSize = 0.5;

    const bakeTexture = (source: THREE.Texture, patch: HTMLCanvasElement) => {
        const image = source.image as CanvasImageSource & { width: number; height: number };
        const atlas = document.createElement("canvas"); atlas.width = image.width; atlas.height = image.height;
        const context = atlas.getContext("2d")!; context.drawImage(image, 0, 0);
        // Bake through the existing triangles so fragmented UV islands stay continuous.
        for (const mapping of mappings) {
            const destination = mapping.destination.map(p => ({ x: p.x * atlas.width, y: p.y * atlas.height })) as Triangle;
            const transform = labelTriangleTransform(mapping.source, destination); if (!transform) continue;
            context.save(); context.beginPath();
            destination.forEach((p, i) => i ? context.lineTo(p.x, p.y) : context.moveTo(p.x, p.y));
            context.closePath(); context.clip(); context.setTransform(...transform);
            context.drawImage(patch, 0, 0); context.restore();
        }
        const texture = source.clone();
        // Texture.clone shares Source; use a new one to keep the original 0.5 L atlas intact.
        texture.source = new THREE.Source(atlas); texture.needsUpdate = true;
        return texture;
    };
    const textureFor = (size: BottleSize) => {
        const cached = textures.get(size); if (cached) return cached;
        const patch = document.createElement("canvas"); patch.width = patchWidth; patch.height = patchHeight;
        const ink = patch.getContext("2d")!;
        ink.fillStyle = `rgb(${red[0]},${red[1]},${red[2]})`; ink.fillRect(0, 0, patchWidth, patchHeight);
        ink.fillStyle = "#ffffff"; ink.font = "700 70px Arial, sans-serif";
        ink.textAlign = "center"; ink.textBaseline = "middle";
        ink.fillText(volumeLabelText(size), patchWidth / 2, patchHeight / 2, patchWidth - 20);
        const texture = bakeTexture(original, patch);
        textures.set(size, texture); return texture;
    };
    const surfaceFor = (source: THREE.Texture | null, normal = false) => {
        if (!source) return null;
        const cached = surfaceTextures.get(source); if (cached) return cached;
        const patch = document.createElement("canvas"); patch.width = patchWidth; patch.height = patchHeight;
        const context = patch.getContext("2d")!;
        if (normal) context.fillStyle = "rgb(128,128,255)";
        else {
            const image = source.image as CanvasImageSource & { width: number; height: number };
            const sample = document.createElement("canvas"); sample.width = sample.height = 1;
            const sampler = sample.getContext("2d")!;
            sampler.drawImage(image, Math.round(image.width * 360 / 2048), Math.round(image.height * 1210 / 2048), 1, 1, 0, 0, 1, 1);
            const pixel = sampler.getImageData(0, 0, 1, 1).data;
            context.fillStyle = `rgb(${pixel[0]},${pixel[1]},${pixel[2]})`;
        }
        context.fillRect(0, 0, patchWidth, patchHeight);
        const texture = bakeTexture(source, patch); surfaceTextures.set(source, texture); return texture;
    };
    const applyMaps = (target: THREE.MeshStandardMaterial, maps: LabelMaps) => {
        target.map = textureFor(current);
        target.normalMap = current === 0.5 ? maps.normalMap : maps.normalMap ? surfaceFor(originalMaps.normalMap, true) : null;
        target.roughnessMap = current === 0.5 ? maps.roughnessMap : maps.roughnessMap ? surfaceFor(originalMaps.roughnessMap) : null;
        target.metalnessMap = current === 0.5 ? maps.metalnessMap : maps.metalnessMap ? surfaceFor(originalMaps.metalnessMap) : null;
    };
    const applyTo = (model: THREE.Object3D) => {
        model.traverse(child => {
            if (!(child instanceof THREE.Mesh)) return;
            for (const target of Array.isArray(child.material) ? child.material : [child.material]) {
                if (!(target instanceof THREE.MeshStandardMaterial) || !target.map) continue;
                if (!materials.has(target)) materials.set(target, { map: target.map, normalMap: target.normalMap, roughnessMap: target.roughnessMap, metalnessMap: target.metalnessMap });
                applyMaps(target, materials.get(target)!);
            }
        });
    };
    applyTo(object);
    return {
        applyTo,
        get text() { return volumeLabelText(current); },
        update(size: BottleSize) {
            if (current === size) return;
            current = size;
            materials.forEach((maps, target) => applyMaps(target, maps));
        },
        dispose() {
            materials.forEach((maps, target) => { Object.assign(target, maps); }); materials.clear();
            textures.forEach(texture => { if (texture !== original) texture.dispose(); }); textures.clear();
            surfaceTextures.forEach(texture => texture.dispose()); surfaceTextures.clear();
        },
    };
}
