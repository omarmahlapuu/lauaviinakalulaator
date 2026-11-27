import * as THREE from "three";
import type { SneakySetting } from "../game/sneakyLevels";
import { SNEAKY_PLACEMENT } from "./sneakyPlacement";

/** All settings share the original character; only props and her task change. */
export function createSneakySettings(scene: THREE.Scene) {
    const mat = (color: number, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness: metalness ? 0.3 : 0.7, metalness });
    const white = mat(0xf7f8f7), ink = mat(0x292e32), red = mat(0xd32e40), teal = mat(0x508d8b), steel = mat(0xbacbd0, 0.7), green = mat(0x4a8855), wood = mat(0xc4a781);
    const box = (root: THREE.Object3D, size: number[], pos: number[], material: THREE.Material) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size as [number, number, number]), material);
        mesh.position.fromArray(pos); mesh.castShadow = true; mesh.receiveShadow = true; root.add(mesh); return mesh;
    };
    const sphere = (root: THREE.Object3D, radius: number, pos: number[], material: THREE.Material) => {
        const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 16, 12), material); mesh.position.fromArray(pos); mesh.castShadow = true; root.add(mesh); return mesh;
    };
    const rod = (root: THREE.Object3D, from: number[], to: number[], radius: number, material: THREE.Material) => {
        const a = new THREE.Vector3().fromArray(from), b = new THREE.Vector3().fromArray(to), direction = b.clone().sub(a);
        const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, direction.length(), 12), material);
        mesh.position.copy(a.add(b).multiplyScalar(0.5)); mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize()); root.add(mesh); mesh.castShadow = true; return mesh;
    };
    const ring = (root: THREE.Object3D, radius: number, tube: number, pos: number[], material: THREE.Material) => {
        const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 8, 32), material); mesh.position.fromArray(pos); root.add(mesh); return mesh;
    };
    const groups = Object.fromEntries((["living", "cleaning", "kitchen", "garden", "car", "grocery", "birthday"] as SneakySetting[]).map(id => {
        const group = new THREE.Group(); group.name = `setting-${id}`; scene.add(group); return [id, group];
    })) as Record<SneakySetting, THREE.Group>;
    const obstacles: Record<SneakySetting, THREE.Object3D[]> = { living: [], cleaning: [], kitchen: [], garden: [], car: [], grocery: [], birthday: [] };
    const obstacle = (id: SneakySetting, mesh: THREE.Object3D) => { obstacles[id].push(mesh); return mesh; };
    const room = (root: THREE.Group, floorColor: number, wallColor: number) => {
        box(root, [18, 0.12, 18], [0, -0.1, 0], mat(floorColor));
        box(root, [15, 6, 0.15], [0, 2.8, -4], mat(wallColor));
        box(root, [0.15, 6, 12], [-5, 2.8, 0], white);
        box(root, [2.6, 1.7, 0.06], [2.9, 2.55, -3.9], teal);
        for (const x of [1.55, 2.9, 4.25]) box(root, [0.055, 1.85, 0.12], [x, 2.55, -3.83], white);
        for (const y of [1.65, 3.45]) box(root, [2.8, 0.06, 0.12], [2.9, y, -3.83], white);
    };
    const cleaning = groups.cleaning; room(cleaning, 0xdbe1e9, 0xe9edf2);
    obstacle("cleaning", box(cleaning, [2.1, 0.35, 2.2], [2.7, 0.35, -2.2], wood));
    obstacle("cleaning", box(cleaning, [2, 0.22, 2.1], [2.7, 0.63, -2.2], white));
    obstacle("cleaning", box(cleaning, [2.1, 1.1, 0.14], [2.7, 0.85, -3.35], teal));
    box(cleaning, [2, 0.04, 1.2], [2.7, 0.76, -1.8], teal);
    for (const x of [2.2, 3.2]) box(cleaning, [0.75, 0.16, 0.45], [x, 0.8, -2.95], white);
    obstacle("cleaning", box(cleaning, [1.3, 2.1, 0.6], [-2.8, 1.05, -3.45], white));
    for (const y of [0.4, 1, 1.6]) {
        box(cleaning, [1.2, 0.04, 0.62], [-2.8, y, -3.43], wood);
        for (let i = 0; i < 5; i++) box(cleaning, [0.13, 0.32 + i % 2 * 0.08, 0.25], [-3.2 + i * 0.2, y + 0.22, -3.3], i % 2 ? teal : red);
    }
    // Vacuuming has its own room, separate from the original seated scene.
    const vacuum = new THREE.Group(); cleaning.add(vacuum);
    box(vacuum, [0.6, 0.12, 0.36], [0, 0.08, 0.45], red);
    rod(vacuum, [0, 0.13, 0.45], [0, 1.13, -0.25], 0.035, steel);
    box(vacuum, [0.16, 0.43, 0.17], [0, 0.45, 0.18], ink);
    ring(vacuum, 0.09, 0.025, [0, 1.12, -0.25], ink).rotation.y = Math.PI / 2;
    for (const x of [-0.23, 0.23]) sphere(vacuum, 0.065, [x, 0.08, 0.45], ink);

    const kitchen = groups.kitchen; room(kitchen, 0xd4e1df, 0xe0e9e6);
    for (const x of [-3.5, -2.3, -1.1, 0.1, 1.3, 2.5]) {
        obstacle("kitchen", box(kitchen, [1.12, 0.93, 0.8], [x, 0.48, -2.9], x < 0 ? teal : white));
        box(kitchen, [0.28, 0.035, 0.05], [x, 0.79, -2.45], steel);
    }
    obstacle("kitchen", box(kitchen, [7.4, 0.09, 0.95], [-0.5, 0.99, -2.85], white));
    box(kitchen, [1.05, 0.035, 0.62], [0.6, 1.05, -2.8], steel);
    box(kitchen, [0.84, 0.03, 0.44], [0.6, 1.07, -2.8], teal);
    rod(kitchen, [0.85, 1.08, -3.12], [0.85, 1.62, -3.12], 0.035, steel);
    rod(kitchen, [0.85, 1.62, -3.12], [0.65, 1.62, -2.85], 0.035, steel);
    const water = rod(kitchen, [0.65, 1.6, -2.85], [0.65, 1.09, -2.85], 0.012, mat(0x98dce7));
    const plate = ring(kitchen, 0.22, 0.032, [0.42, 1.21, -2.48], white); plate.rotation.x = -0.65;
    for (let i = 0; i < 5; i++) { const dish = ring(kitchen, 0.2, 0.018, [-0.4, 1.07 + i * 0.035, -2.8], white); dish.rotation.x = Math.PI / 2; }
    for (const x of [-3.4, -2.2, -1]) box(kitchen, [1.08, 0.8, 0.42], [x, 2.45, -3.65], white);
    box(kitchen, [0.75, 0.06, 0.65], [-2.4, 1.06, -2.8], ink);
    for (const x of [-2.6, -2.2]) for (const z of [-3, -2.6]) ring(kitchen, 0.12, 0.015, [x, 1.1, z], steel).rotation.x = Math.PI / 2;

    const garden = groups.garden;
    box(garden, [24, 0.15, 24], [0, -0.12, 0], mat(0x9bbf8b));
    box(garden, [1.5, 0.03, 8], [-2.2, 0, 0], mat(0xd2d9d5));
    for (let x = -6; x <= 6; x += 0.4) box(garden, [0.27, 1.25, 0.1], [x, 0.6, -4], white);
    for (const y of [0.3, 0.95]) box(garden, [13, 0.09, 0.12], [0, y, -4.08], wood);
    for (const x of [0.8, 3]) {
        obstacle("garden", box(garden, [1.5, 0.18, 3.4], [x, 0.05, -1.8], wood));
        obstacle("garden", box(garden, [1.32, 0.2, 3.2], [x, 0.06, -1.8], mat(0x665a50)));
        for (let z = -3; z <= -0.5; z += 0.55) {
            rod(garden, [x, 0.2, z], [x, 0.65, z], 0.018, green);
            for (const dx of [-0.13, 0.13]) sphere(garden, 0.15, [x + dx, 0.47, z], green);
            sphere(garden, 0.085, [x, 0.67, z], z < -1.5 ? red : mat(0xf4d65b));
        }
    }
    for (const x of [-4, 4.7]) {
        rod(garden, [x, 0, -5], [x, 3, -5], 0.12, wood);
        sphere(garden, 1.25, [x, 3.1, -5], green);
    }
    const rake = new THREE.Group(); garden.add(rake);
    rod(rake, [0, 0.05, 0.4], [0, 1.45, -0.2], 0.025, wood);
    box(rake, [0.6, 0.06, 0.08], [0, 0.08, 0.4], steel);
    for (let x = -0.25; x <= 0.25; x += 0.1) rod(rake, [x, 0.08, 0.4], [x, 0.02, 0.57], 0.014, steel);

    // The cabin stays fixed while near and distant scenery passes the windows.
    const car = groups.car;
    box(car, [40, 0.1, 70], [0, -0.3, -18], mat(0x92af88));
    box(car, [5, 0.03, 64], [0, -0.23, -18], mat(0x69777e));
    for (const x of [-2.3, 2.3]) box(car, [0.06, 0.015, 64], [x, -0.2, -18], white);
    const lanes = new THREE.Group(); car.add(lanes);
    for (let z = -48; z < 12; z += 4) box(lanes, [0.07, 0.015, 1.7], [0, -0.2, z], white);
    const roadside = new THREE.Group(), distant = new THREE.Group();
    roadside.name = "car-roadside-near"; distant.name = "car-roadside-far"; car.add(roadside, distant);
    const passing: { object: THREE.Group; start: number }[] = [];
    for (const side of [-1, 1]) {
        for (let i = 0; i < 10; i++) {
            const tree = new THREE.Group(), x = side * (4.8 + i % 3 * 0.28);
            const start = -48 + i * 6 + (side > 0 ? 2 : 0);
            tree.position.set(x, 0, start); roadside.add(tree); passing.push({ object: tree, start });
            const height = 2.2 + i % 3 * 0.25;
            rod(tree, [0, -0.2, 0], [0, height, 0], 0.12, wood);
            sphere(tree, 0.85 + i % 2 * 0.15, [0, height + 0.35, 0], green);
            const marker = new THREE.Group(); marker.position.set(side * 3.1, 0, start + 3); roadside.add(marker);
            passing.push({ object: marker, start: start + 3 });
            box(marker, [0.12, 0.75, 0.14], [0, 0.16, 0], white);
            box(marker, [0.13, 0.12, 0.15], [0, 0.4, 0], red);
        }
        for (let i = 0; i < 8; i++) {
            const grove = new THREE.Group(), start = -48 + i * 7.5 + (side > 0 ? 3 : 0);
            grove.position.set(side * (10 + i % 2 * 1.5), 0, start); distant.add(grove); passing.push({ object: grove, start });
            rod(grove, [0, -0.2, 0], [0, 3, 0], 0.18, wood);
            sphere(grove, 1.5, [0, 3.3, 0], teal);
            sphere(grove, 1.05, [1, 2.8, -0.5], green);
        }
    }
    obstacle("car", box(car, [5.4, 0.5, 1.2], [0, 1.12, -2.1], ink));
    box(car, [5.2, 0.1, 3.6], [0, -0.09, -0.7], ink);
    box(car, [5.4, 0.12, 2.4], [0, 3.25, -1.2], ink);
    for (const x of [-2.6, 2.6]) {
        box(car, [0.15, 2.2, 0.15], [x, 2.1, -2.55], steel).rotation.x = -0.22;
        box(car, [0.15, 1.1, 3.6], [x, 0.7, -0.7], ink);
    }
    box(car, [0.65, 0.25, 0.1], [0, 2.95, -2.25], ink);
    box(car, [0.5, 0.17, 0.02], [0, 2.95, -2.18], steel);
    const wheel = ring(car, 0.39, 0.045, [-0.95, 1.55, -1.24], ink); wheel.rotation.x = -0.35;
    for (const x of [-0.95, 1.05]) {
        obstacle("car", box(car, [0.85, 1, 0.3], [x, 1, 0], mat(0x4b5659)));
        obstacle("car", box(car, [0.45, 0.3, 0.14], [x, 1.8, 0.2], ink));
        box(car, [0.85, 0.24, 1], [x, 0.6, -0.4], ink);
    }
    box(car, [0.65, 0.26, 0.03], [-0.95, 1.43, -1.45], teal);

    const grocery = groups.grocery; room(grocery, 0xe1e5e7, 0xf4f6f6);
    const foodColors = [red, teal, mat(0xf4ce62), green, mat(0xb375a3)];
    for (const shelfX of [-3.4, 2.6]) {
        obstacle("grocery", box(grocery, [2.15, 2.8, 0.12], [shelfX, 1.4, -3.5], teal));
        for (let row = 0; row < 4; row++) {
            const y = 0.35 + row * 0.63;
            obstacle("grocery", box(grocery, [2.2, 0.06, 0.7], [shelfX, y, -3.15], white));
            for (let item = 0; item < 7; item++) {
                box(grocery, [0.23, 0.35 + item % 2 * 0.08, 0.26], [shelfX - 0.88 + item * 0.29, y + 0.22, -3.12], foodColors[(row + item) % foodColors.length]);
                box(grocery, [0.16, 0.06, 0.01], [shelfX - 0.88 + item * 0.29, y - 0.01, -2.79], white);
            }
        }
    }
    const cart = new THREE.Group(); grocery.add(cart);
    obstacles.grocery.push(cart);
    for (const x of [-0.4, 0.4]) for (const z of [-0.4, 0.4]) sphere(cart, 0.07, [x, 0.13, z], ink);
    for (const y of [0.4, 0.55, 0.7, 0.85, 1]) {
        for (const x of [-0.43, 0.43]) rod(cart, [x, y, -0.45], [x, y, 0.45], 0.012, steel);
        for (const z of [-0.45, 0.45]) rod(cart, [-0.43, y, z], [0.43, y, z], 0.012, steel);
    }
    for (const x of [-0.43, 0.43]) for (const z of [-0.45, 0.45]) rod(cart, [x, 0.13, z], [x, 1, z], 0.023, steel);
    rod(cart, [-0.43, 1, -0.45], [0.43, 1, -0.45], 0.04, red);
    for (let i = 0; i < 5; i++) box(cart, [0.18, 0.3, 0.2], [-0.24 + i * 0.12, 0.6, 0.1], foodColors[i]);

    const birthday = groups.birthday; room(birthday, 0xe4dedc, 0xf1e4e6);
    const seatZ = SNEAKY_PLACEMENT.birthday.z;
    obstacle("birthday", box(birthday, [0.85, 1.05, 0.12], [0.65, 1, seatZ - 0.35], wood));
    box(birthday, [0.85, 0.15, 0.9], [0.65, 0.7, seatZ], wood);
    for (const x of [0.3, 1]) for (const z of [seatZ - 0.35, seatZ + 0.35]) box(birthday, [0.07, 0.65, 0.07], [x, 0.32, z], wood);
    const table = new THREE.Group(); table.position.y = -0.15; birthday.add(table);
    obstacle("birthday", box(table, [5.6, 0.12, 1.6], [0, 1.03, -0.7], wood));
    obstacle("birthday", box(table, [5.7, 0.035, 1.65], [0, 1.11, -0.7], white));
    for (const x of [-2.4, 2.4]) for (const z of [-1.25, -0.15]) obstacle("birthday", box(table, [0.1, 0.89, 0.1], [x, 0.555, z], wood));
    for (const x of [-1.6, 0.2, 1.8]) {
        ring(table, 0.23, 0.025, [x, 1.15, -0.8], teal).rotation.x = Math.PI / 2;
        const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.05, 0.2, 16), steel); glass.position.set(x + 0.36, 1.23, -0.98); table.add(glass);
    }
    const cake = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.22, 32), mat(0xf2bdca)); cake.position.set(-0.6, 1.25, -0.6); table.add(cake);
    ring(table, 0.39, 0.035, [-0.6, 1.36, -0.6], white).rotation.x = Math.PI / 2;
    const flames: THREE.Mesh[] = [];
    for (const x of [-0.8, -0.6, -0.4]) { rod(table, [x, 1.36, -0.6], [x, 1.61, -0.6], 0.018, red); flames.push(sphere(table, 0.035, [x, 1.66, -0.6], mat(0xffc658))); }
    const guests: THREE.Group[] = [];
    for (const x of [-1.75, 2.25]) {
        const guest = new THREE.Group(); guest.position.set(x, 0, -2.05); birthday.add(guest);
        box(guest, [0.62, 0.8, 0.4], [0, 1.2, 0], x < 0 ? teal : mat(0x607685));
        sphere(guest, 0.32, [0, 1.97, 0], mat(0xe3ac91));
        sphere(guest, 0.34, [0, 2.1, -0.09], x < 0 ? mat(0xb4b3ae) : ink);
        for (const eyeX of [-0.1, 0.1]) sphere(guest, 0.025, [eyeX, 2, 0.3], ink);
        for (const armX of [-0.35, 0.35]) rod(guest, [armX, 1.5, 0], [armX, 1.02, 0.35], 0.075, mat(0xe3ac91));
        box(guest, [0.8, 0.9, 0.12], [0, 0.9, -0.35], wood); guests.push(guest);
    }
    for (let i = 0; i < 13; i++) {
        const x = -3.8 + i * 0.6, y = 3.35 - Math.sin(i / 12 * Math.PI) * 0.45;
        const flag = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.32, 3), foodColors[i % 5]); flag.position.set(x, y, -3.75); flag.rotation.z = Math.PI; birthday.add(flag);
    }
    for (const x of [-3.6, 3.7]) { sphere(birthday, 0.28, [x, 2.9, -2.8], x < 0 ? red : teal); rod(birthday, [x, 0.1, -2.8], [x, 2.6, -2.8], 0.006, steel); }
    let active: SneakySetting = "living";
    return {
        obstacles,
        set(id: SneakySetting) { active = id; Object.entries(groups).forEach(([key, group]) => { group.visible = key === id; }); },
        animate(time: number, working: boolean) {
            const motion = working ? Math.sin(time * 2.8) : 0;
            vacuum.position.set(0.7, -0.055, 1 + motion * 0.08);
            rake.position.set(-0.6, -0.045, -1 + motion * 0.12); rake.rotation.x = motion * 0.04;
            plate.rotation.z = motion * 0.3; water.scale.x = 0.8 + Math.sin(time * 20) * 0.15;
            wheel.rotation.z = Math.sin(time * 0.8) * 0.05;
            const travel = time * 8;
            lanes.position.z = travel % 4;
            for (const { object, start } of passing) object.position.z = -48 + ((start + 48 + travel) % 60 + 60) % 60;
            cart.position.set(1.05, 0, -0.5); cart.rotation.y = -0.3;
            if (active === "birthday") {
                guests.forEach((guest, i) => { guest.rotation.y = Math.sin(time * 0.6 + i * 2) * 0.12; });
                flames.forEach((flame, i) => flame.scale.setScalar(1 + Math.sin(time * 12 + i) * 0.15));
            }
        },
    };
}
