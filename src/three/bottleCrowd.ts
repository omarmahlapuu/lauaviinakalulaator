import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { bottleScale } from "../data/bottleModel";
import type { BottleCrowd, BottleSize } from "../types";
import { modeledChasers } from "../data/chasers";
import type { VolumeLabel } from "./bottleVolumeLabel";

export const crowdSlots = (vodka: number, chasers: number) => {
    const counts = [vodka, chasers].map(value => Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0);
    const slots: { kind:"vodka" | "limpa"; x:number; z:number; yaw:number }[] = [];
    const noise = (seed:number) => {
        const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
        return value - Math.floor(value) - 0.5;
    };
    let row = 0, column = 0;
    while (counts[0] || counts[1]) {
        const kind = counts[slots.length % 2] ? slots.length % 2 : counts[0] ? 0 : 1;
        counts[kind]--;
        const i = slots.length;
        const depth = 6.2 + row * 2.1;
        const columns = row < 2 ? 2 : Math.max(3, Math.floor(2 * (1 + depth * 0.1) / 1.85) + 1);
        const u = column / (columns - 1) * 2 - 1;
        const spread = row === 0 ? 1.3 : (columns - 1) * 1.85 / 2;
        const x = u * spread + Math.sin(row * 2.4) * 0.12 + noise(i + 1) * 0.16;
        const z = -depth - (1 - u * u) * 0.3 + noise(i + 91) * 0.24;
        slots.push({ kind:kind === 0 ? "vodka" : "limpa", x, z, yaw:noise(i + 403) * 0.38 });
        column++;
        if (column === columns) { row++; column = 0; }
    }
    return slots;
};

export const crowdCameraLift = (count: number) => Number.isFinite(count) ? 4.2 * (1 - Math.exp(-Math.max(0, count - 6) / 38)) : 0;

export const createBottleCrowd = (scene: THREE.Scene) => {
    const root = new THREE.Group();
    root.name = "BottleCrowd";
    scene.add(root);
    const assets = new Map<string, THREE.Group>();
    const borrowed = new Set<string>();
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    let disposed = false, revision = 0, signature = "";
    let volumeLabel: VolumeLabel = null;
    const disposeAsset = (object: THREE.Object3D) => {
        const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>(), textures = new Set<THREE.Texture>();
        object.traverse(child => {
            if (!(child instanceof THREE.Mesh)) return;
            geometries.add(child.geometry);
            (Array.isArray(child.material) ? child.material : [child.material]).forEach(material => {
                materials.add(material);
                Object.values(material).forEach(value => { if (value instanceof THREE.Texture) textures.add(value); });
            });
        });
        geometries.forEach(value => value.dispose()); materials.forEach(value => value.dispose()); textures.forEach(value => value.dispose());
    };
    for (const kind of [...modeledChasers, "vodka-far", ...modeledChasers.map(id => `${id}-far`)]) loader.load(`/models/crowd-${kind}.glb`, gltf => {
        if (disposed) { disposeAsset(gltf.scene); return; }
        const bounds = new THREE.Box3().setFromObject(gltf.scene);
        const center = bounds.getCenter(new THREE.Vector3());
        const scale = (kind.startsWith("vodka") ? 6.2 : kind.startsWith("mahl") ? 4.6 : 7) / (bounds.max.y - bounds.min.y);
        const template = new THREE.Group();
        template.add(gltf.scene); template.scale.setScalar(scale);
        template.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
        template.updateMatrixWorld(true);
        if (kind.startsWith("vodka")) volumeLabel?.applyTo(template);
        assets.set(kind, template); revision++;
    }, undefined, () => { /* A failed asset never substitutes a different product. */ });

    const clear = () => {
        root.children.forEach(child => { if (child instanceof THREE.InstancedMesh) child.dispose(); });
        root.clear();
    };
    return {
        setVolumeLabel(label: VolumeLabel) {
            volumeLabel = label;
            assets.forEach((template, kind) => { if (kind.startsWith("vodka")) label?.applyTo(template); });
            revision++;
        },
        setVodka(template: THREE.Group) {
            template.updateMatrixWorld(true);
            assets.set("vodka", template); borrowed.add("vodka"); revision++;
        },
        get revision() { return signature; },
        update(crowd: BottleCrowd, size: BottleSize) {
            const key = `${crowd.vodka}:${crowd.chasers}:${crowd.chaserId}:${size}:${revision}`;
            if (signature === key) return;
            signature = key; clear();
            const supported = modeledChasers.includes(crowd.chaserId);
            const slots = crowdSlots(crowd.vodka, supported ? crowd.chasers : 0);
            for (const [key, template] of assets) {
                const kind = key.replace("-far", "");
                if (kind !== "vodka" && kind !== crowd.chaserId) continue;
                const far = key.endsWith("-far");
                const positions = slots.filter((slot, index) => (slot.kind === "vodka" ? kind === "vodka" : kind === crowd.chaserId) && (far ? index >= 24 : index < 24 || !assets.has(`${kind}-far`)));
                if (!positions.length) continue;
                template.traverse(child => {
                    if (!(child instanceof THREE.Mesh)) return;
                    const instances = new THREE.InstancedMesh(child.geometry, child.material, positions.length);
                    instances.name = `Crowd-${kind}`;
                    instances.userData.crowdAsset = key;
                    instances.layers.set(1);
                    const placement = new THREE.Object3D();
                    positions.forEach((slot, i) => {
                        placement.position.set(slot.x, -3.1, slot.z);
                        placement.rotation.y = slot.yaw;
                        placement.scale.setScalar(0.78 * (kind === "vodka" ? bottleScale(size) : 1));
                        placement.updateMatrix();
                        instances.setMatrixAt(i, new THREE.Matrix4().multiplyMatrices(placement.matrix, child.matrixWorld));
                    });
                    instances.instanceMatrix.needsUpdate = true;
                    instances.computeBoundingSphere();
                    root.add(instances);
                });
            }
        },
        get ready() { return assets.has("vodka") && modeledChasers.every(id => assets.has(id)); },
        get counts() {
            const count = (kind:string) => {
                const levels = new Map<string, number>();
                root.children.forEach(child => {
                    if (child instanceof THREE.InstancedMesh && child.name === `Crowd-${kind}`) {
                        const key = child.userData.crowdAsset as string;
                        levels.set(key, Math.max(levels.get(key) ?? 0, child.count));
                    }
                });
                return Array.from(levels.values()).reduce((sum, value) => sum + value, 0);
            };
            return { vodka:count("vodka"), chasers:modeledChasers.reduce((total, id) => total + count(id), 0) };
        },
        dispose() { disposed = true; clear(); root.removeFromParent(); assets.forEach((asset,key) => { if (!borrowed.has(key)) disposeAsset(asset); }); assets.clear(); },
    };
};
