import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { SneakySnapshot } from "../game/sneakyRound";

export function createSneakyRoom(parent: THREE.Scene) {
    const scene = new THREE.Group(); parent.add(scene);
    const material = (color: number, roughness = 0.75) => new THREE.MeshStandardMaterial({ color, roughness });
    const white = material(0xf8f9f8), fabric = material(0xdbdfdd), red = material(0xcf2839), ink = material(0x25282b);
    const skin = material(0xefba9b, 0.65), hair = material(0x362a2c, 0.4), green = material(0x51866b), gold = material(0xc4a457, 0.3);
    const box = (parent: THREE.Object3D, dimensions: number[], position: number[], mat: THREE.Material, radius = 0.04) => {
        const mesh = new THREE.Mesh(new RoundedBoxGeometry(dimensions[0], dimensions[1], dimensions[2], 3, radius), mat);
        mesh.position.fromArray(position); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
    };
    const ball = (parent: THREE.Object3D, dimensions: number[], position: number[], mat: THREE.Material) => {
        const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 20), mat);
        mesh.scale.fromArray(dimensions); mesh.position.fromArray(position); mesh.castShadow = true; parent.add(mesh); return mesh;
    };
    const limb = (parent: THREE.Object3D, from: number[], to: number[], radius: number, mat: THREE.Material) => {
        const a = new THREE.Vector3().fromArray(from), b = new THREE.Vector3().fromArray(to), direction = b.clone().sub(a);
        const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, Math.max(0.001, direction.length() - radius * 2), 6, 12), mat);
        mesh.position.copy(a.add(b).multiplyScalar(0.5)); mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
        mesh.castShadow = true; parent.add(mesh); return mesh;
    };
    box(scene, [18, 0.15, 18], [0, -0.1, 0], material(0xd9e1df));
    box(scene, [13, 6, 0.15], [0, 2.8, -3.7], white);
    box(scene, [0.15, 6, 10], [-4.7, 2.8, -0.4], white);
    box(scene, [5, 0.018, 3.5], [0.4, 0.005, -0.9], material(0xeff0ed), 0.008);
    const sofa = new THREE.Group(); sofa.name = "sofa"; scene.add(sofa);
    for (const x of [-0.95, 2.6]) for (const z of [-2.45, -1.5]) box(sofa, [0.08, 0.25, 0.08], [x, 0.15, z], ink, 0.01);
    box(sofa, [4, 0.45, 1.25], [0.8, 0.45, -2], fabric, 0.15);
    const sofaClearance = [box(sofa, [4.1, 0.85, 0.35], [0.8, 1.05, -2.55], fabric, 0.12)];
    for (const x of [-1.15, 2.75]) sofaClearance.push(box(sofa, [0.3, 0.7, 1.4], [x, 0.72, -1.98], fabric, 0.1));
    for (const x of [-0.45, 0.8, 2.05]) box(sofa, [1.17, 0.16, 1.05], [x, 0.73, -1.92], white, 0.07);
    const pillow = box(sofa, [0.6, 0.58, 0.18], [2.13, 1.09, -2.3], red, 0.1); pillow.rotation.z = -0.16;

    box(scene, [1.6, 0.6, 0.65], [-3.25, 0.34, -2.72], white);
    box(scene, [1.58, 0.025, 0.66], [-3.25, 0.66, -2.72], ink, 0.008);
    const tv = box(scene, [1.85, 1.18, 0.09], [-3.2, 1.55, -2.8], ink, 0.025); tv.rotation.y = 0.2;
    const screen = new THREE.MeshBasicMaterial({ color: 0x91b9bc });
    const tvScreen = new THREE.MeshBasicMaterial({ color: 0x91b9bc, toneMapped: false });
    const display = new THREE.Mesh(new THREE.PlaneGeometry(1.74, 1.05), tvScreen);
    display.position.z = 0.055; tv.add(display);
    limb(scene, [-3.2, 0.7, -2.8], [-3.2, 0.97, -2.8], 0.035, ink);
    box(scene, [0.65, 0.04, 0.3], [-3.2, 0.7, -2.8], ink, 0.015);

    box(scene, [1.2, 2.9, 0.06], [3.6, 1.5, -3.56], material(0xc3cbca), 0.01);
    const door = box(scene, [1.04, 2.75, 0.07], [3.6, 1.47, -3.49], material(0xe9eeeb), 0.015);
    const handle = new THREE.Group(); handle.position.set(-0.35, 0, 0.09); door.add(handle);
    box(handle, [0.22, 0.045, 0.045], [0.07, 0, 0], ink, 0.015);
    box(scene, [1.1, 0.08, 0.3], [3.6, 0.03, -3.1], material(0x9ea9a5));
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.19, 0.42, 24), white); pot.position.set(-1.95, 0.22, -3); pot.castShadow = true; scene.add(pot);
    for (let i = 0; i < 7; i++) {
        const angle = i * 2.4, height = 0.7 + (i % 3) * 0.19;
        limb(scene, [-1.95, 0.4, -3], [-1.95 + Math.cos(angle) * 0.26, height, -3 + Math.sin(angle) * 0.22], 0.012, green);
        const leaf = ball(scene, [0.1, 0.23, 0.025], [-1.95 + Math.cos(angle) * 0.3, height + 0.1, -3 + Math.sin(angle) * 0.25], green); leaf.rotation.set(0.3, angle, Math.cos(angle) * 0.7);
    }
    const wallArt = new THREE.Group(); scene.add(wallArt);
    box(wallArt, [1.25, 1.55, 0.06], [-0.7, 2.7, -3.54], ink, 0.01);
    box(wallArt, [1.13, 1.43, 0.03], [-0.7, 2.7, -3.49], white, 0.005);
    box(wallArt, [0.24, 0.96, 0.02], [-0.96, 2.7, -3.46], red, 0.002);
    box(wallArt, [0.34, 0.24, 0.02], [-0.53, 2.34, -3.46], ink, 0.002);

    const person = new THREE.Group(); person.position.set(0.65, 0.054, -1.95); person.rotation.y = -0.25; parent.add(person);
    const upperBody = new THREE.Group(); person.add(upperBody);
    const torso = box(upperBody, [0.65, 0.75, 0.38], [0, 1.22, 0], red, 0.16);
    torso.rotation.x = 0.04;
    limb(upperBody, [0, 1.52, 0], [0, 1.76, 0.02], 0.1, skin);
    const seatedLegs = new THREE.Group(), standingLegs = new THREE.Group(); person.add(seatedLegs, standingLegs);
    const walkLegs: THREE.Group[] = [];
    standingLegs.visible = false;
    for (const x of [-0.18, 0.18]) {
        limb(seatedLegs, [x, 0.86, 0], [x, 0.68, 0.64], 0.135, ink);
        limb(seatedLegs, [x, 0.68, 0.64], [x, 0.13, 0.73], 0.1, ink);
        box(seatedLegs, [0.25, 0.16, 0.44], [x, 0.04, 0.82], white, 0.06);
        const leg = new THREE.Group(); leg.position.set(x, 0.94, 0); standingLegs.add(leg); walkLegs.push(leg);
        limb(leg, [0, 0, 0], [0, -0.74, 0.02], 0.12, ink);
        box(leg, [0.25, 0.16, 0.4], [0, -0.84, 0.1], white, 0.06);
    }
    const leftArm = new THREE.Group(); upperBody.add(leftArm);
    const leftUpper = limb(leftArm, [-0.31, 1.49, 0.02], [-0.43, 1.03, 0.18], 0.105, red);
    const leftLower = limb(leftArm, [-0.43, 1.03, 0.18], [-0.19, 1.08, 0.48], 0.075, skin);
    const questionArm = new THREE.Group(); questionArm.position.set(0.31, 1.49, 0.02); upperBody.add(questionArm);
    const rightUpper = limb(questionArm, [0, 0, 0], [0.12, -0.45, 0.14], 0.105, red);
    const rightLower = limb(questionArm, [0.12, -0.45, 0.14], [-0.15, -0.38, 0.48], 0.075, skin);
    const rightFist = ball(questionArm, [0.075, 0.085, 0.055], [-0.17, -0.37, 0.48], skin);
    const leftFist = ball(leftArm, [0.075, 0.085, 0.055], [-0.16, 1.12, 0.5], skin);
    const phone = box(upperBody, [0.18, 0.31, 0.035], [0, 1.23, 0.52], ink, 0.025); phone.rotation.x = -0.3;
    box(phone, [0.14, 0.25, 0.009], [0, 0, 0.024], screen, 0.01);

    const head = new THREE.Group(); head.position.set(0, 1.96, 0.02); head.rotation.y = -1; upperBody.add(head);
    ball(head, [0.33, 0.4, 0.3], [0, 0.02, -0.05], hair);
    ball(head, [0.285, 0.35, 0.245], [0, -0.02, 0.07], skin);
    for (const x of [-0.29, 0.29]) {
        ball(head, [0.045, 0.08, 0.045], [x, -0.02, 0.05], skin);
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.009, 8, 20), gold); hoop.position.set(x, -0.1, 0.06); head.add(hoop);
        ball(head, [0.055, 0.29, 0.16], [x * 0.92, -0.1, -0.045], hair);
    }
    const fringe = ball(head, [0.29, 0.13, 0.16], [-0.04, 0.23, 0.18], hair); fringe.rotation.z = 0.18;
    const brows: THREE.Mesh[] = [];
    for (const x of [-0.115, 0.115]) {
        ball(head, [0.068, 0.055, 0.029], [x, 0.025, 0.292], white);
        ball(head, [0.026, 0.035, 0.019], [x, 0.022, 0.318], ink);
        ball(head, [0.009, 0.011, 0.006], [x - 0.008, 0.035, 0.336], white);
        brows.push(box(head, [0.112, 0.019, 0.025], [x, 0.115, 0.295], hair, 0.008));
    }
    ball(head, [0.042, 0.057, 0.04], [0, -0.055, 0.316], skin);
    const mouth = ball(head, [0.044, 0.008, 0.012], [0, -0.155, 0.286], material(0x733b3f));

    const hand = new THREE.Group();
    limb(hand, [0.14, -0.2, 0.03], [0.43, -0.65, 0.08], 0.115, ink);
    limb(hand, [0.09, -0.1, 0.025], [0.19, -0.32, 0.04], 0.09, skin);
    ball(hand, [0.13, 0.14, 0.09], [0.07, -0.035, 0.045], skin);
    for (let i = 0; i < 4; i++) limb(hand, [-0.08, 0.055 - i * 0.045, 0.09], [0.11, 0.07 - i * 0.045, 0.11], 0.021, skin);
    // Move pivots without changing the original seated or standing silhouette.
    leftArm.position.set(-0.31, 1.49, 0.02);
    leftArm.children.forEach(child => child.position.sub(leftArm.position));
    upperBody.position.y = 0.9;
    upperBody.children.forEach(child => { child.position.y -= 0.9; });
    return { head, person, torso, brows, mouth, handle, phone, hand, questionArm, leftArm, upperBody, walkLegs, rightUpper, rightLower, rightFist, leftUpper, leftLower, leftFist, interior: scene, sofa, sofaClearance, seatedLegs, standingLegs, tvScreen, tv, wallArt };
}

export function poseSneakyCharacter(actors: ReturnType<typeof createSneakyRoom>, state: SneakySnapshot, headYaw: number, elapsed: number, animated: boolean) {
    const caught = state.phase === "caught";
    const attention = state.gaze === "warning" ? state.tension * 0.65 : state.gaze === "watching" ? 1 : 0;
    actors.head.rotation.set(caught ? -0.03 : state.gaze === "away" ? 0.025 : -0.06, headYaw, caught ? -0.1 : state.gaze === "warning" ? -0.04 : 0);
    actors.brows.forEach((brow, i) => { brow.rotation.z = (i === 0 ? -1 : 1) * (caught ? 0.34 : attention * 0.15); brow.position.y = 0.115 + attention * 0.02; });
    actors.mouth.scale.set(caught ? 0.033 : 0.044, caught ? 0.032 : 0.008, 0.012);
    actors.questionArm.rotation.set(caught ? -0.4 : 0, 0, caught ? 1.5 : attention * 0.12);
    actors.handle.rotation.z = state.gaze === "warning" && state.cue === "door" && animated ? Math.sin(state.tension * Math.PI * 4) * 0.28 : 0;
    actors.torso.scale.y = state.phase === "running" && animated ? 1 + Math.sin(elapsed * 2.1) * 0.009 : 1;
}
