import * as THREE from "three";

export const createShotGlassMaterial = () => new THREE.MeshPhysicalMaterial({
    color:0xb8c8cd, metalness:0, roughness:0.075, transmission:0.2,
    thickness:0.3, ior:1.52, envMapIntensity:1.25, clearcoat:1,
    // Refraction supplies transparency; alpha blending would wash out the glass.
    transparent:false, opacity:1, depthWrite:false, side:THREE.FrontSide,
});

export const prepareShotGlass = (object: THREE.Object3D) => {
    object.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(object);
    const height = bounds.max.y - bounds.min.y;
    if (!Number.isFinite(height) || height <= 0) throw new Error("Shot glass has no measurable geometry");
    const center = bounds.getCenter(new THREE.Vector3());
    const scale = 1.08 / height;
    const group = new THREE.Group();
    group.name = "MeshyShotGlass";
    group.add(object);
    group.scale.setScalar(scale);
    group.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
    const material = createShotGlassMaterial();
    const oldMaterials = new Set<THREE.Material>();
    object.traverse(child => {
        if (!(child instanceof THREE.Mesh)) return;
        (Array.isArray(child.material) ? child.material : [child.material]).forEach(value => oldMaterials.add(value));
        child.material = material;
        child.castShadow = false;
    });
    oldMaterials.forEach(value => value.dispose());
    return { group, material };
};
