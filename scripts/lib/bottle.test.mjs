import assert from "node:assert/strict";
import { test, before, after } from "node:test";
import { Document } from "@gltf-transform/core";
import { createServer } from "vite";
import { createServer as createHttpServer } from "node:http";
import * as THREE from "three";
import { rigBottle } from "./rig-bottle.mjs";

let server, pourPose, createPourAnimation, prepareShotGlass, crowdSlots, crowdCameraLift, shotBlur, idleRotationSpeed;
before(async () => {
    server = await createServer({ server: { middlewareMode: true, hmr: { server: createHttpServer() } }, appType: "custom" });
    ({ pourPose } = await server.ssrLoadModule("/src/three/pourTimeline.ts"));
    ({ createPourAnimation } = await server.ssrLoadModule("/src/three/pourAnimation.ts"));
    ({ prepareShotGlass } = await server.ssrLoadModule("/src/three/shotGlass.ts"));
    ({ crowdSlots, crowdCameraLift } = await server.ssrLoadModule("/src/three/bottleCrowd.ts"));
    ({ shotBlur } = await server.ssrLoadModule("/src/data/shotEffects.ts"));
    ({ idleRotationSpeed } = await server.ssrLoadModule("/src/three/idleRotation.ts"));
});
after(async () => { await server?.close(); });

test("stationary crowd preserves exact quantities and keeps every slot behind the action", () => {
    for (const [vodka, chasers] of [[0,0], [2,3], [0,2], [1390,2780]]) {
        const slots = crowdSlots(vodka, chasers);
        assert.equal(slots.filter(slot => slot.kind === "vodka").length, vodka);
        assert.equal(slots.filter(slot => slot.kind === "limpa").length, chasers);
        assert(slots.every(slot => slot.z <= -6 && Number.isFinite(slot.x) && Math.abs(slot.yaw) <= 0.19));
        assert.equal(new Set(slots.map(slot => `${slot.x}:${slot.z}`)).size, slots.length);
    }
    assert.equal(crowdSlots(-1, NaN).length, 0);
});

test("crowd is deterministic, naturally staggered and leaves physical room between bottles", () => {
    const slots = crowdSlots(158, 158);
    assert.deepEqual(slots, crowdSlots(158,158));
    assert(new Set(slots.map(slot => slot.x.toFixed(2))).size > slots.length / 2);
    assert(new Set(slots.map(slot => slot.yaw.toFixed(3))).size > 100);
    for (let i=0;i<slots.length;i++) for (let j=i+1;j<slots.length;j++) {
        assert(Math.hypot(slots[i].x-slots[j].x,slots[i].z-slots[j].z)>1.5);
    }
});

test("camera rises with the crowd but has a strict elevation limit", () => {
    assert.equal(crowdCameraLift(0),0); assert.equal(crowdCameraLift(6),0);
    assert(crowdCameraLift(20)>0); assert(crowdCameraLift(100)>crowdCameraLift(20));
    assert(crowdCameraLift(100000)<=4.2); assert.equal(crowdCameraLift(NaN),0);
});

test("replacement glass keeps refraction but has reduced transmission and solid alpha", () => {
    const original = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.6, 2), new THREE.MeshStandardMaterial({ color:0x000000 }));
    original.position.set(3, 4, -2);
    const { group, material } = prepareShotGlass(original);
    group.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(group);
    assert(Math.abs(bounds.max.y - bounds.min.y - 1.08) < 1e-6);
    assert(Math.abs(bounds.min.y) < 1e-6);
    assert(Math.abs(bounds.getCenter(new THREE.Vector3()).x) < 1e-6);
    assert.equal(material.transmission, 0.2);
    assert.equal(material.transparent, false);
    assert.equal(material.opacity, 1);
    assert.equal(material.thickness, 0.3);
    assert.equal(material.color.getHex(), 0xb8c8cd);
    assert.equal(material.map, null);
    assert.equal(original.material, material);
    original.geometry.dispose(); material.dispose();
});

test("cap clipping preserves triangle area, winding, UVs and the closed silhouette", () => {
    const document = new Document();
    const buffer = document.createBuffer();
    const attribute = (type, values) => document.createAccessor().setType(type).setArray(new Float32Array(values)).setBuffer(buffer);
    const primitive = document.createPrimitive()
        .setAttribute("POSITION", attribute("VEC3", [0, 0, 0, 1, 1, 0, 0, 1, 0]))
        .setAttribute("NORMAL", attribute("VEC3", [0, 0, 1, 0, 0, 1, 0, 0, 1]))
        .setAttribute("TEXCOORD_0", attribute("VEC2", [0, 0, 1, 1, 0, 1]));
    const original = document.createNode().setMesh(document.createMesh().addPrimitive(primitive));
    document.createScene().addChild(original);
    rigBottle(document);
    let area = 0, maxY = -Infinity, minY = Infinity;
    for (const node of document.getRoot().listNodes()) {
        const part = node.getMesh().listPrimitives()[0];
        const positions = part.getAttribute("POSITION").getArray();
        const uv = part.getAttribute("TEXCOORD_0").getArray();
        const indices = part.getIndices().getArray();
        for (let i = 0; i < indices.length; i += 3) {
            const vertices = Array.from(indices.subarray(i, i + 3), index => {
                const x = positions[index * 3], y = positions[index * 3 + 1] + node.getTranslation()[1];
                assert(Math.abs(uv[index * 2] - x) < 1e-6);
                assert(Math.abs(uv[index * 2 + 1] - y) < 1e-6);
                maxY = Math.max(maxY, y); minY = Math.min(minY, y);
                return [x, y];
            });
            const [a, b, c] = vertices;
            const signedArea = ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;
            assert(signedArea > 0); area += signedArea;
        }
    }
    assert(Math.abs(area - 0.5) < 1e-6);
    assert.equal(minY, 0); assert(Math.abs(maxY - 1) < 1e-6);
    assert(document.getRoot().listNodes().some(node => node.getName() === "LauaViinCap"));
    rigBottle(document);
    assert.equal(document.getRoot().listNodes().length, 2);
});

test("pour timing opens before tilting and stops flowing before recapping", () => {
    assert.equal(pourPose(0).capLift, 0);
    assert(pourPose(2.2).capLift > 0.2);
    assert.equal(pourPose(2.2).tilt, 0);
    assert.equal(pourPose(4.1).tilt, 1);
    assert.equal(pourPose(4.1).flow, 1);
    assert(pourPose(4.1).fill > 0 && pourPose(4.1).fill < 1);
    assert.equal(pourPose(12.5).tilt, 0);
    assert.equal(pourPose(12.5).flow, 0);
    assert.equal(pourPose(15.2).capLift, 0);
    assert.equal(pourPose(15.2).capTurn, 0);
    assert.equal(pourPose(8.5).phase, "drinking");
    assert.equal(pourPose(9.2).phase, "throwing");
    assert.equal(pourPose(9.6).impact, true);
    assert.equal(pourPose(12).glass, 0);
});

const fixture = () => {
    const scene = new THREE.Scene(), carrier = new THREE.Group(), model = new THREE.Group();
    scene.add(carrier); carrier.position.y = -3.1; carrier.add(model);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.4), new THREE.MeshStandardMaterial());
    cap.name = "LauaViinCap"; cap.position.y = 6; model.add(cap);
    return { scene, carrier, model, cap };
};

test("fallback shot glass uses the same stronger glass material as the loaded asset", () => {
    const { scene, carrier, model } = fixture();
    const animation = createPourAnimation(scene, carrier, model);
    const material = scene.getObjectByName("ShotGlassRig").children[0].material;
    const replacement = prepareShotGlass(new THREE.Mesh(new THREE.CylinderGeometry(), new THREE.MeshStandardMaterial()));
    for (const property of ["transmission", "opacity", "transparent", "roughness", "thickness", "ior", "depthWrite", "side"]) {
        assert.equal(material[property], replacement.material[property]);
    }
    assert(material.color.equals(replacement.material.color));
    animation.dispose();
    replacement.group.traverse(object => { if (object instanceof THREE.Mesh) object.geometry.dispose(); });
    replacement.material.dispose();
});

test("idle rotation keeps the label slow and smoothly speeds up the side and back by 50%", () => {
    assert.equal(idleRotationSpeed(0), 0.18);
    assert.equal(idleRotationSpeed(Math.PI / 4), 0.18);
    assert.equal(idleRotationSpeed(Math.PI / 2), 0.27);
    assert.equal(idleRotationSpeed(Math.PI), 0.27);
    const transition = idleRotationSpeed(Math.PI / 3);
    assert(transition > 0.18 && transition < 0.27);
    for (let yaw = -Math.PI * 4; yaw <= Math.PI * 4; yaw += 0.01) {
        const speed = idleRotationSpeed(yaw);
        assert(speed >= 0.18 && speed <= 0.27);
        assert(Math.abs(speed - idleRotationSpeed(-yaw)) < 1e-12);
        assert(Math.abs(speed - idleRotationSpeed(yaw + Math.PI * 2)) < 1e-12);
        assert(Math.abs(speed - idleRotationSpeed(yaw + 0.0001)) < 0.0001);
    }
    const { scene, carrier, model } = fixture();
    const animation = createPourAnimation(scene, carrier, model);
    animation.update(0.1, false);
    assert(Math.abs(carrier.rotation.y - 0.018) < 1e-12);
    carrier.rotation.y = Math.PI;
    animation.update(0.1, false);
    assert(Math.abs(carrier.rotation.y - Math.PI - 0.027) < 1e-12);
    animation.dispose();
});

test("visual blur increases gently every third virtual shot and stays capped", () => {
    for (const count of [0, 1, 2, -1, NaN, Infinity]) assert.equal(shotBlur(count), 0);
    assert.equal(shotBlur(3), 0.35);
    assert.equal(shotBlur(5), 0.35);
    assert.equal(shotBlur(6), 0.7);
    assert.equal(shotBlur(24), 2.8);
    assert.equal(shotBlur(1000), 2.8);
    // Clearing at shot six leaves the lifetime counter intact and restarts the effect.
    assert.equal(shotBlur(8 - 6), 0);
    assert.equal(shotBlur(9 - 6), 0.35);
});

test("shots count once after drinking, never on request or an early cancellation", () => {
    const { scene, carrier, model } = fixture();
    let shots = 0;
    const animation = createPourAnimation(scene, carrier, model, () => {}, undefined, () => shots++);
    const start = () => { assert(animation.start()); animation.update(0, false); };
    start(); animation.update(8, false); assert.equal(shots, 0);
    animation.cancel(); animation.update(60, false); assert.equal(shots, 0);
    start(); animation.update(8.89, false); assert.equal(shots, 0);
    animation.update(0.02, false); assert.equal(shots, 1);
    animation.update(0.5, false); animation.cancel(); assert.equal(shots, 1);
    start(); animation.update(20, false); assert.equal(shots, 2);
    animation.update(60, false); assert.equal(shots, 2);
    start(); animation.update(1, true); animation.update(60, false); assert.equal(shots, 2);
    animation.dispose();
});

test("cap returns exactly, volume changes stay finite, and reduced motion cancels the pour", () => {
    const { scene, carrier, model, cap } = fixture();
    const original = cap.position.clone();
    const animation = createPourAnimation(scene, carrier, model);
    assert(animation);
    assert.equal(animation.update(60, false).phase, "idle");
    animation.start();
    assert.equal(animation.update(0.01, false).phase, "preparing");
    assert.equal(animation.update(4.1, false).phase, "pouring");
    for (const volume of [0.5, 0.7, 1]) {
        carrier.scale.setScalar(Math.cbrt(volume / 0.7));
        const state = animation.update(0.05, false);
        scene.updateMatrixWorld(true);
        assert(state.fill > 0);
        scene.traverse(object => assert(object.matrixWorld.elements.every(Number.isFinite)));
    }
    assert.equal(animation.update(12, false).phase, "idle");
    assert.equal(animation.update(60, false).phase, "idle");
    animation.start(); animation.update(0.01, false);
    assert.equal(animation.update(0.7, false).phase, "unscrewing");
    assert.equal(animation.update(1, true).phase, "idle");
    assert.equal(carrier.rotation.y, 0);
    animation.dispose();
    assert.equal(cap.parent, model);
    assert(cap.position.equals(original));
    assert.equal(scene.children.length, 1);
});

test("unrigged replacement models keep rendering without a pouring animation", () => {
    assert.equal(createPourAnimation(new THREE.Scene(), new THREE.Group(), new THREE.Group()), null);
});

test("the hollow glass neck stays with the bottle when the cap moves, for every volume", () => {
    for (const volume of [0.5, 0.7, 1]) {
        const { scene, carrier, model, cap } = fixture();
        const scale = Math.cbrt(volume / 0.7);
        carrier.scale.setScalar(scale);
        scene.updateMatrixWorld(true);
        const closedCap = new THREE.Box3().setFromObject(cap);
        const animation = createPourAnimation(scene, carrier, model);
        const neck = scene.getObjectByName("BottleNeck");
        const mouth = scene.getObjectByName("BottleMouth");
        const glass = scene.getObjectByName("BottleNeckGlass");
        const roof = scene.getObjectByName("CapInnerRoof");
        const start = mouth.getWorldPosition(new THREE.Vector3());
        const neckBounds = new THREE.Box3().setFromObject(neck);
        assert(start.y > closedCap.min.y + 0.2 * scale);
        assert(start.y < closedCap.max.y - 0.02 * scale);
        assert(neckBounds.max.x < closedCap.max.x && neckBounds.min.x > closedCap.min.x);
        assert(roof.getWorldPosition(new THREE.Vector3()).y > start.y);
        assert.equal(glass.material.transmission, 0.9);
        assert(scene.getObjectByName("BottleNeckThread"));
        assert.equal(cap.getObjectByName("BottleNeck"), undefined);
        animation.start(); animation.update(0, false); animation.update(2.3, false);
        scene.updateMatrixWorld(true);
        assert(mouth.getWorldPosition(new THREE.Vector3()).distanceTo(start) < 1e-8);
        assert(!new THREE.Box3().setFromObject(cap).containsPoint(start));
        animation.update(1.8, false);
        scene.updateMatrixWorld(true);
        // Wrist motion deliberately wobbles the stream around its target.
        assert(Math.abs(mouth.getWorldPosition(new THREE.Vector3()).x - 1.4) < 0.1);
        animation.cancel(); scene.updateMatrixWorld(true);
        assert(mouth.getWorldPosition(new THREE.Vector3()).distanceTo(start) < 1e-8);
        let disposed = false;
        glass.geometry.addEventListener("dispose", () => disposed = true);
        animation.dispose();
        assert(disposed);
        assert.equal(scene.getObjectByName("BottleNeck"), undefined);
    }
});

test("cap rests on the floor and the shot approaches the viewer, not the bottle", () => {
    const { scene, carrier, model, cap } = fixture();
    const camera = new THREE.PerspectiveCamera(30, 0.6, 0.1, 200);
    camera.position.set(-1.1, 0.6, 30);
    const animation = createPourAnimation(scene, carrier, model, () => {}, camera);
    animation.start(); animation.update(0.01, false); animation.update(4.1, false);
    scene.updateMatrixWorld(true);
    assert(Math.abs(new THREE.Box3().setFromObject(cap).min.y - (-3.075)) < 1e-5);
    animation.update(4.5, false);
    const glass = scene.getObjectByName("ShotGlassRig");
    assert(Math.abs(camera.position.z - glass.position.z - 3.5) < 1e-5);
    assert(Math.abs(camera.position.x - glass.position.x) < 0.2);
    animation.dispose();
});

test("manual shots reject overlap and emit one impact per sequence", () => {
    const { scene, carrier, model } = fixture();
    let impacts = 0;
    const animation = createPourAnimation(scene, carrier, model, () => impacts++);
    assert(animation.start());
    animation.update(0.01, false);
    assert.equal(animation.start(), false);
    assert.equal(animation.update(8.3, false).phase, "drinking");
    assert.equal(animation.update(0.9, false).phase, "throwing");
    assert.equal(animation.update(0.4, false).phase, "shattering");
    animation.update(0.1, false);
    assert.equal(impacts, 1);
    animation.update(3, false);
    assert(animation.start());
    animation.update(0.01, false);
    animation.update(9.7, false);
    assert.equal(impacts, 2);
    animation.update(0.01, true);
    scene.updateMatrixWorld(true);
    scene.traverse(object => assert(object.matrixWorld.elements.every(Number.isFinite)));
    animation.dispose();
});

test("the throw releases immediately and breaks only at its later impact time", () => {
    assert.equal(pourPose(9).toss, 0);
    assert(Math.abs(pourPose(9.06).toss - 0.1) < 1e-8);
    assert.equal(pourPose(9.59).phase, "throwing");
    assert.equal(pourPose(9.59).impact, false);
    assert.equal(pourPose(9.6).impact, true);
    assert.equal(pourPose(9.6).debris, 0);
});

test("the glass launches continuously away from the viewer and shatters behind the bottle", () => {
    for (const volume of [0.5, 0.7, 1]) for (const distance of [25, 70]) {
        const { scene, carrier, model } = fixture();
        carrier.scale.setScalar(Math.cbrt(volume / 0.7));
        const camera = new THREE.PerspectiveCamera(30, distance === 25 ? 1.6 : 0.46, 0.1, 200);
        camera.position.set(-1.1, 0.6, distance);
        let impacts = 0;
        const animation = createPourAnimation(scene, carrier, model, () => impacts++, camera);
        const glass = scene.getObjectByName("ShotGlassRig");
        const center = () => { scene.updateMatrixWorld(true); return new THREE.Vector3(0, 0.54, 0).applyMatrix4(glass.matrixWorld); };
        animation.start(); animation.update(0, false); animation.update(8.999, false);
        const sip = center(); animation.update(0.001, false);
        const release = center(); assert(release.distanceTo(sip) < 0.001);
        animation.update(0.06, false);
        let previous = center();
        assert(release.z - previous.z > (release.z + 4.8) * 0.08);
        assert(previous.y > release.y);
        for (let i=0;i<10;i++) {
            animation.update(0.05, false);
            const current = center();
            assert(current.z < previous.z); assert(current.y >= -3.1 + 0.53);
            assert(new THREE.Box3().setFromObject(glass).min.y > -3.13);
            previous = current;
        }
        assert.equal(impacts, 0);
        assert.equal(animation.update(0.041, false).phase, "shattering");
        const landing = center();
        assert(Math.abs(landing.x - 3.4) < 1e-8); assert(Math.abs(landing.z + 4.8) < 1e-8);
        assert.equal(glass.visible, false); assert.equal(impacts, 1);
        const shadow = scene.getObjectByName("ShotGlassShadow");
        assert(Math.abs(shadow.position.x - 3.4) < 1e-8); assert(Math.abs(shadow.position.z + 4.8) < 1e-8);
        const debris = scene.getObjectByName("ShotGlassDebris");
        assert(debris.children.every(shard => Math.abs(shard.position.x - 3.4) < 0.01 && Math.abs(shard.position.z + 4.8) < 0.01));
        animation.update(0.2, false);
        assert.equal(impacts, 1); assert(debris.children.every(shard => shard.position.z < -4.8));
        animation.cancel(); assert.equal(shadow.visible, false); assert.equal(debris.visible, false);
        animation.dispose();
    }
});
