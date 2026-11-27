import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { TARA_SAFE } from "../game/taraCatalog";

function roundedPath(path: THREE.Path, width: number, depth: number, radius: number) {
    const x = width / 2, z = depth / 2;
    path.moveTo(-x + radius, -z); path.lineTo(x - radius, -z);
    path.quadraticCurveTo(x, -z, x, -z + radius); path.lineTo(x, z - radius);
    path.quadraticCurveTo(x, z, x - radius, z); path.lineTo(-x + radius, z);
    path.quadraticCurveTo(-x, z, -x, z - radius); path.lineTo(-x, -z + radius);
    path.quadraticCurveTo(-x, -z, -x + radius, -z);
}

export function createTaraBasket() {
    const group = new THREE.Group(); group.name = "laudur-shopping-basket"; group.position.set(TARA_SAFE.x, 0, TARA_SAFE.z);
    const plastic = new THREE.MeshStandardMaterial({ color: 0xd8282b, roughness: 0.42, metalness: 0.02 });
    const trim = new THREE.MeshPhysicalMaterial({ color: 0xd8282b, roughness: 0.3, clearcoat: 0.35, clearcoatRoughness: 0.3 });
    const black = new THREE.MeshStandardMaterial({ color: 0x25282b, roughness: 0.4 });
    const metal = new THREE.MeshStandardMaterial({ color: 0xbfc8c4, metalness: 0.85, roughness: 0.28 });
    const mesh = <T extends THREE.Material>(geometry: THREE.BufferGeometry, material: T, x = 0, y = 0, z = 0) => {
        const object = new THREE.Mesh(geometry, material); object.position.set(x, y, z);
        object.castShadow = true; object.receiveShadow = true; group.add(object); return object;
    };
    const rim = (width: number, depth: number, y: number, material: THREE.Material) => {
        const shape = new THREE.Shape(); roundedPath(shape, width, depth, 0.12);
        const hole = new THREE.Path(); roundedPath(hole, width - 0.13, depth - 0.13, 0.075); shape.holes.push(hole);
        const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.055, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 8, steps: 1 });
        geometry.rotateX(-Math.PI / 2); return mesh(geometry, material, 0, y);
    };
    rim(1.08, 0.92, 0.09, plastic);
    const top = rim(1.36, 1.16, 0.56, trim); top.name = "basket-open-rim";

    const segments: { a: number[]; b: number[]; thick: number }[] = [];
    const rib = (a: number[], b: number[], thick = 1) => segments.push({ a, b, thick });
    for (const sign of [-1, 1]) {
        for (let i = -4; i <= 4; i++) rib([i * 0.12, 0.14, sign * 0.41], [i * 0.12 * 1.27, 0.58, sign * 0.54]);
        for (let i = -2; i <= 2; i++) rib([sign * 0.5, 0.14, i * 0.16], [sign * 0.64, 0.58, i * 0.16 * 1.3]);
        for (const z of [-1, 1]) rib([sign * 0.5, 0.14, z * 0.41], [sign * 0.64, 0.58, z * 0.54], 1.8);
    }
    for (const y of [0.25, 0.38, 0.5]) {
        const t = (y - 0.14) / 0.44, x = 0.5 + 0.14 * t, z = 0.41 + 0.13 * t;
        for (const sign of [-1, 1]) { rib([-x, y, sign * z], [x, y, sign * z]); rib([sign * x, y, -z], [sign * x, y, z]); }
    }
    for (let i = -3; i <= 3; i++) rib([i * 0.14, 0.125, -0.41], [i * 0.14, 0.125, 0.41]);
    for (let i = -2; i <= 2; i++) rib([-0.5, 0.125, i * 0.16], [0.5, 0.125, i * 0.16]);
    // Batch the open lattice so the basket stays inexpensive on mobile GPUs.
    const lattice = new THREE.InstancedMesh(new RoundedBoxGeometry(0.028, 1, 0.028, 2, 0.012), plastic, segments.length);
    const transform = new THREE.Object3D(), axis = new THREE.Vector3(0, 1, 0);
    segments.forEach(({ a, b, thick }, i) => {
        const start = new THREE.Vector3().fromArray(a), end = new THREE.Vector3().fromArray(b), delta = end.clone().sub(start);
        transform.position.copy(start).add(end).multiplyScalar(0.5); transform.quaternion.setFromUnitVectors(axis, delta.clone().normalize());
        transform.scale.set(thick, delta.length(), thick); transform.updateMatrix(); lattice.setMatrixAt(i, transform.matrix);
    });
    lattice.castShadow = true; lattice.receiveShadow = true; group.add(lattice);
    for (const sign of [-1, 1]) {
        const points = [[-0.5, 0.59, sign * 0.54], [-0.49, 0.68, sign * 0.68], [-0.4, 0.73, sign * 0.76], [0.4, 0.73, sign * 0.76], [0.49, 0.68, sign * 0.68], [0.5, 0.59, sign * 0.54]].map(point => new THREE.Vector3().fromArray(point));
        mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, false, "centripetal"), 32, 0.026, 8, false), black);
        mesh(new RoundedBoxGeometry(0.42, 0.06, 0.065, 2, 0.025), black, 0, 0.73, sign * 0.76);
        for (const x of [-0.5, 0.5]) { const pin = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.045, 12), metal, x, 0.59, sign * 0.55); pin.rotation.x = Math.PI / 2; }
    }
    for (const x of [-0.4, 0.4]) mesh(new RoundedBoxGeometry(0.09, 0.09, 0.7, 2, 0.02), black, x, 0.045);
    mesh(new RoundedBoxGeometry(0.94, 0.27, 0.035, 2, 0.04), black, 0, 0.41, 0.515);
    const label = mesh(new THREE.PlaneGeometry(0.86, 0.23), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), 0, 0.41, 0.535);
    label.castShadow = false;
    const contents = new THREE.Group(); contents.name = "basket-contents"; group.add(contents);
    return { group, trim, contents, label, top };
}
