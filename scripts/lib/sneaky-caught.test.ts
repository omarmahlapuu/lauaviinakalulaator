import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { OBB } from "three/addons/math/OBB.js";
import { createSneakyCaughtAnimation, createSneakyCaughtPlan, sampleSneakyCaught } from "../../src/three/sneakyCaught";
import { createSneakyRoom, poseSneakyCharacter } from "../../src/three/sneakyRoom";
import { createSneakySettings } from "../../src/three/sneakySettings";
import { placeSneakyCharacter, frameSneakyCamera } from "../../src/three/sneakyPlacement";
import { SNEAKY_LEVELS, type SneakySetting } from "../../src/game/sneakyLevels";
import { initialSneakySnapshot } from "../../src/game/sneakyRound";

function fixture(setting: SneakySetting, narrow = false) {
    const scene = new THREE.Scene(), actors = createSneakyRoom(scene), settings = createSneakySettings(scene);
    const animation = createSneakyCaughtAnimation(actors);
    const camera = new THREE.PerspectiveCamera(setting === "car" ? 56 : 41, narrow ? 390 / 571 : 1200 / 508, 0.05, 60); scene.add(camera);
    frameSneakyCamera(camera, setting, narrow ? 7.2 : 6.4, false);
    const state = { ...initialSneakySnapshot(), phase: "caught" as const, gaze: "watching" as const, tension: 1 };
    poseSneakyCharacter(actors, state, setting === "car" ? -1.9 : 0.25, 0, true);
    placeSneakyCharacter(actors, setting, 1, 0, false); settings.set(setting); settings.animate(0, false);
    actors.interior.visible = setting === "living"; scene.updateMatrixWorld(true);
    return { scene, actors, settings, animation, camera, dispose() {
        scene.add(actors.hand); const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>();
        scene.traverse(object => { if (object instanceof THREE.Mesh) { geometries.add(object.geometry); (Array.isArray(object.material) ? object.material : [object.material]).forEach(material => materials.add(material)); } });
        geometries.forEach(item => item.dispose()); materials.forEach(item => item.dispose());
    } };
}

test("all seven scenes keep her face in the left half of desktop and mobile views", () => {
    for (const narrow of [false, true]) for (const level of SNEAKY_LEVELS) {
        const f = fixture(level.id, narrow);
        try {
            const face = f.actors.head.getWorldPosition(new THREE.Vector3()).project(f.camera);
            assert(face.x > -0.85 && face.x <= 0, `${level.id}: face must stay visible left of the bottle`);
            assert(Math.abs(face.y) < 0.8, `${level.id}: face must stay in frame`);
        } finally { f.dispose(); }
    }
});

test("each lose sequence approaches when distant, hits exactly twice, and resets cleanly", () => {
    for (const level of SNEAKY_LEVELS) {
        const f = fixture(level.id);
        try {
            const plan = createSneakyCaughtPlan(level.id, f.camera);
            f.animation.start(level.id, f.camera); const hits: number[] = [];
            for (let frame = 0; frame < 240; frame++) hits.push(...f.animation.advance(1 / 60));
            assert.deepEqual(hits, [0, 1], level.id); assert.equal(f.animation.active, false);
            assert.deepEqual(f.animation.advance(5), []);
            const start = sampleSneakyCaught(plan, 0), end = sampleSneakyCaught(plan, plan.duration);
            if (level.id === "car") assert.deepEqual(start.position, end.position);
            else assert(end.position.distanceTo(plan.viewer) < start.position.distanceTo(plan.viewer) - 1);
            f.animation.pose(f.camera); f.animation.reset();
            assert.equal(f.animation.hits, 0); assert.equal(f.animation.active, false);
            assert(Math.abs(f.actors.upperBody.rotation.x) < 1e-8); assert(Math.abs(f.actors.walkLegs[0].rotation.x) < 1e-8);
            f.animation.start(level.id, f.camera); assert.equal(f.animation.active, true); assert.equal(f.animation.elapsed, 0);
        } finally { f.dispose(); }
    }
});

test("camera jolts only at the two impacts and settles quickly", () => {
    const f = fixture("living");
    try {
        const plan = createSneakyCaughtPlan("living", f.camera);
        for (const hit of plan.impacts) {
            assert(sampleSneakyCaught(plan, hit).shake.length() > 0.03);
            assert.equal(sampleSneakyCaught(plan, hit - 0.01).shake.length(), 0);
            assert.equal(sampleSneakyCaught(plan, hit + 0.24).shake.length(), 0);
        }
        for (let t = 0; t < plan.duration; t += 0.001) {
            const sample = sampleSneakyCaught(plan, t); assert(sample.shake.length() < 0.07); assert(Math.abs(sample.roll) <= 0.025);
        }
        assert.equal(sampleSneakyCaught(plan, plan.duration).shake.length(), 0);
    } finally { f.dispose(); }
});

test("all approach paths keep bodies clear of major furniture and fists out of the near plane", () => {
    for (const level of SNEAKY_LEVELS) for (const narrow of [false, true]) {
        const f = fixture(level.id, narrow);
        try {
            const plan = createSneakyCaughtPlan(level.id, f.camera);
            const solids = level.id === "living" ? f.actors.sofaClearance : f.settings.obstacles[level.id];
            f.animation.start(level.id, f.camera);
            for (let frame = 0; frame < Math.ceil(plan.duration * 60); frame++) {
                f.animation.advance(1 / 60); f.animation.pose(f.camera); f.scene.updateMatrixWorld(true);
                f.actors.person.traverse(object => { assert(object.matrixWorld.elements.every(Number.isFinite), `${level.id} non-finite rig transform`); });
                const parts = [f.actors.torso, f.actors.head, f.actors.questionArm, f.actors.leftArm, f.actors.standingLegs.visible ? f.actors.standingLegs : f.actors.seatedLegs];
                for (const part of parts) part.traverse(mesh => {
                    if (!(mesh instanceof THREE.Mesh)) return;
                    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
                    const bounds = new OBB().fromBox3(mesh.geometry.boundingBox!).applyMatrix4(mesh.matrixWorld);
                    for (const solid of solids) solid.traverse(other => {
                        if (!(other instanceof THREE.Mesh)) return;
                        if (!other.geometry.boundingBox) other.geometry.computeBoundingBox();
                        const obstacle = new OBB().fromBox3(other.geometry.boundingBox!).applyMatrix4(other.matrixWorld);
                        assert(!bounds.intersectsOBB(obstacle), `${level.id} intersects furniture, frame ${frame}, narrow ${narrow}`);
                    });
                });
                for (const hand of [f.actors.leftFist, f.actors.rightFist]) {
                    const point = hand.getWorldPosition(new THREE.Vector3());
                    assert(point.toArray().every(Number.isFinite)); assert(point.distanceTo(f.camera.position) > 0.15, `${level.id} hand clips the camera`);
                }
            }
            const face = f.actors.head.getWorldPosition(new THREE.Vector3()).project(f.camera);
            assert(Math.abs(face.x) < 0.1 && Math.abs(face.y) < 0.1, `${level.id} final closeup stays centered`);
        } finally { f.dispose(); }
    }
});
