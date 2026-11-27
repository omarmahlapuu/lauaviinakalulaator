import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { TARA_BIN, TARA_ORIGIN, TARA_SAFE } from "../game/taraCatalog";

function textTexture(title: string, subtitle = "", color = "#ffffff", background = "#287253") {
    const canvas = document.createElement("canvas"); canvas.width = 512; canvas.height = 256;
    const context = canvas.getContext("2d")!;
    context.fillStyle = background; context.fillRect(0, 0, 512, 256);
    context.textAlign = "center"; context.fillStyle = color; context.font = "800 72px Arial"; context.fillText(title, 256, subtitle ? 118 : 153);
    if (subtitle) { context.font = "700 30px Arial"; context.fillText(subtitle, 256, 188); }
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; return texture;
}

export function createTaraArena(scene: THREE.Scene) {
    const white = new THREE.MeshStandardMaterial({ color: 0xf9faf9, roughness: 0.75 });
    const ink = new THREE.MeshStandardMaterial({ color: 0x272d2b, roughness: 0.55 });
    const bumper = new THREE.MeshStandardMaterial({ color: 0xd8282b, roughness: 0.35, metalness: 0.12 });
    const green = new THREE.MeshStandardMaterial({ color: 0x287253, roughness: 0.4 });
    const steel = new THREE.MeshStandardMaterial({ color: 0xc5d0cb, roughness: 0.3, metalness: 0.8 });
    const box = (parent: THREE.Object3D, size: number[], position: number[], material: THREE.Material, radius = 0.03) => {
        const mesh = new THREE.Mesh(new RoundedBoxGeometry(size[0], size[1], size[2], 2, radius), material);
        mesh.position.fromArray(position); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
    };
    box(scene, [25, 0.1, 25], [0, -0.15, -1], white);
    box(scene, [6.2, 0.12, 12.4], [0, -0.06, -1.25], new THREE.MeshStandardMaterial({ color: 0xe8edeb, roughness: 0.85 }));
    for (const x of [-2.83, 2.83]) {
        box(scene, [0.035, 0.01, 11.8], [x, 0.014, -1.25], new THREE.MeshBasicMaterial({ color: 0xffffff }), 0.003);
        for (const z of [-6, -4, -2, 0, 2, 4]) box(scene, [0.12, 0.015, 0.34], [x, 0.02, z], bumper, 0.005);
    }
    for (let z = -6.6; z < 3; z += 0.55) box(scene, [0.018, 0.008, 0.18], [0, 0.012, z], new THREE.MeshBasicMaterial({ color: 0xc3cec7 }), 0.003);
    for (const z of [-5, -3, -1, 1, 3]) box(scene, [5.85, 0.008, 0.018], [0, 0.008, z], new THREE.MeshBasicMaterial({ color: 0xcad4ce }), 0.003);
    const glass = new THREE.MeshStandardMaterial({ color: 0xb7d0c4, roughness: 0.25, transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide });
    for (const x of [-3.1, 3.1]) {
        box(scene, [0.08, 3.7, 12.5], [x, 1.85, -1.25], glass, 0.01);
        box(scene, [0.18, 0.12, 12.5], [x, 0.08, -1.25], bumper);
        box(scene, [0.1, 0.07, 12.5], [x, 3.7, -1.25], steel, 0.02);
        for (const z of [-7.45, -3.3, 0.85, 4.95]) {
            box(scene, [0.09, 3.7, 0.09], [x, 1.85, z], steel, 0.015);
            box(scene, [0.23, 0.06, 0.23], [x, 0.03, z], ink, 0.02);
        }
    }
    box(scene, [6.4, 0.45, 0.12], [0, 0.22, -7.5], white);
    box(scene, [6.4, 0.08, 0.16], [0, 0.46, -7.5], bumper);
    const launch = new THREE.Mesh(new THREE.RingGeometry(0.38, 0.43, 48), new THREE.MeshBasicMaterial({ color: 0xd8282b, side: THREE.DoubleSide }));
    launch.rotation.x = -Math.PI / 2; launch.position.set(TARA_ORIGIN.x, 0.16, TARA_ORIGIN.z); scene.add(launch);
    const podium = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.42, 0.15, 40), white); podium.position.set(0, 0.075, TARA_ORIGIN.z); podium.receiveShadow = true; scene.add(podium);
    const bin = new THREE.Group(); bin.position.z = TARA_BIN.startZ; scene.add(bin);
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.55, 1.01, 48, 1, true), white); shell.position.y = 0.54; shell.castShadow = true; shell.receiveShadow = true; bin.add(shell);
    const inside = new THREE.Mesh(new THREE.CylinderGeometry(0.605, 0.52, 0.98, 48, 1, true), new THREE.MeshStandardMaterial({ color: 0x214e3d, side: THREE.BackSide, roughness: 0.85 })); inside.position.y = 0.54; bin.add(inside);
    const bottom = new THREE.Mesh(new THREE.CircleGeometry(0.54, 48), new THREE.MeshStandardMaterial({ color: 0x15382b })); bottom.rotation.x = -Math.PI / 2; bottom.position.y = 0.06; bin.add(bottom);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.05, 10, 48), green); rim.rotation.x = Math.PI / 2; rim.position.y = TARA_BIN.height; rim.castShadow = true; bin.add(rim);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.646, 0.605, 0.43, 40, 1, true, -0.65, 1.3), new THREE.MeshStandardMaterial({ map: textTexture("TAARA", "♻"), roughness: 0.65 })); band.position.y = 0.61; bin.add(band);
    const foot = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.035, 8, 48), ink); foot.rotation.x = Math.PI / 2; foot.position.y = 0.035; bin.add(foot);
    for (let i = 0; i < 24; i++) {
        const angle = i / 24 * Math.PI * 2;
        const rib = box(bin, [0.025, 0.76, 0.025], [Math.sin(angle) * 0.59, 0.45, Math.cos(angle) * 0.59], steel, 0.01);
        rib.rotation.y = angle;
    }
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.626, 0.022, 8, 48), steel); collar.rotation.x = Math.PI / 2; collar.position.y = 0.91; bin.add(collar);
    for (const x of [-0.69, 0.69]) box(bin, [0.11, 0.24, 0.18], [x, 0.78, 0], ink, 0.045);
    const safe = new THREE.Group(); safe.position.set(TARA_SAFE.x, 0, TARA_SAFE.z); scene.add(safe);
    const safeOutline = new THREE.MeshBasicMaterial({ color: 0xd8282b });
    box(safe, [1.25, 0.1, 1.2], [0, 0.05, 0], white, 0.06);
    for (const x of [-0.63, 0.63]) box(safe, [0.025, 0.04, 1.2], [x, 0.13, 0], safeOutline, 0.005);
    for (const z of [-0.6, 0.6]) box(safe, [1.25, 0.04, 0.025], [0, 0.13, z], safeOutline, 0.005);
    const safeLabel = new THREE.Mesh(new THREE.PlaneGeometry(1.14, 0.56), new THREE.MeshBasicMaterial({ map: textTexture("LAUDUR", "HOIA ALLES", "#272d2b", "#ffffff"), side: THREE.DoubleSide }));
    safeLabel.rotation.x = -Math.PI / 2; safeLabel.position.set(0, 0.11, 0); safe.add(safeLabel);
    const safeBottles = new THREE.Group(); safe.add(safeBottles);
    return { bin, rim, green, bumper, safe, safeBottles, safeOutline, launch };
}
