import assert from "node:assert/strict";
import { test } from "node:test";
import { SneakyRound } from "../../src/game/sneakyRound";
import { readSneakyBest, saveSneakyBest } from "../../src/game/sneakyScores";
import * as THREE from "three";
import { OBB } from "three/addons/math/OBB.js";
import { createSneakyRoom, poseSneakyCharacter } from "../../src/three/sneakyRoom";
import { SNEAKY_BASE_LEVELS, SNEAKY_DIFFICULTY_MULTIPLIER, SNEAKY_LEVELS, SNEAKY_TOTAL_SHOTS, SNEAKY_V4_LEVELS } from "../../src/game/sneakyLevels";
import { sneakySway } from "../../src/game/sneakySway";
import { createSneakySettings } from "../../src/three/sneakySettings";
import { placeSneakyCharacter } from "../../src/three/sneakyPlacement";
const advance = (round: SneakyRound, seconds: number) => { for (let i = 0; i < Math.ceil(seconds * 120); i++) round.update(1 / 120); };

test("idle games cannot score and first glance has a visible warning", () => {
    const round = new SneakyRound(() => 0.5);
    round.hold(true); advance(round, 4); assert.equal(round.snapshot.phase, "ready");
    round.start(); advance(round, 2.99); assert.equal(round.snapshot.gaze, "away");
    advance(round, 0.02); assert.equal(round.snapshot.gaze, "warning"); assert.equal(round.snapshot.cue, "head");
    advance(round, 0.7); assert.equal(round.snapshot.gaze, "warning"); assert.equal(round.snapshot.score, 0);
});
test("holding raises the bottle and scores discrete virtual sips, release stops progress", () => {
    const round = new SneakyRound(); round.start(); round.hold(true); advance(round, 1.6);
    assert.equal(round.snapshot.score, 1); assert.equal(round.snapshot.tilt, 1);
    round.hold(false); const progress = round.snapshot.progress; advance(round, 0.25);
    assert.equal(round.snapshot.tilt, 0); assert.equal(round.snapshot.progress, progress);
});
test("ignoring a warning freezes the scene and score at caught", () => {
    const round = new SneakyRound(() => 0.5); round.start(); advance(round, 1); round.hold(true); advance(round, 3.5);
    assert.equal(round.snapshot.phase, "caught"); assert.equal(round.snapshot.gaze, "watching");
    const frozen = round.snapshot; round.hold(true); advance(round, 5); assert.deepEqual(round.snapshot, frozen);
});
test("releasing on warning safely lowers the bottle and counts an avoided glance", () => {
    const round = new SneakyRound(() => 0.5); round.start(); round.hold(true); advance(round, 3.02);
    round.hold(false); advance(round, 3.1);
    assert.equal(round.snapshot.phase, "running"); assert.equal(round.snapshot.gaze, "away"); assert.equal(round.snapshot.dodges, 1);
});
test("raising the bottle while watched is caught even after a safe release", () => {
    const round = new SneakyRound(() => 0.5); round.start(); advance(round, 4.2);
    assert.equal(round.snapshot.gaze, "watching"); round.hold(true); advance(round, 0.1);
    assert.equal(round.snapshot.phase, "caught");
});
test("fake-out warnings never count as real glances", () => {
    const round = new SneakyRound(() => 0); round.start(); advance(round, 8.3);
    assert.equal(round.snapshot.dodges, 1); assert.equal(round.snapshot.phase, "running");
    advance(round, 1.5); assert.equal(round.snapshot.dodges, 1);
});
test("pause freezes every timer and releases input; resume never resumes holding", () => {
    const round = new SneakyRound(); round.start(); round.hold(true); advance(round, 1); round.pause();
    const frozen = round.snapshot; advance(round, 10); assert.deepEqual(round.snapshot, frozen); assert.equal(frozen.holding, false);
    round.resume(); advance(round, 0.3); assert.equal(round.snapshot.tilt, 0); assert.equal(round.snapshot.holding, false);
});
test("missing the first quota ends at 30 seconds, restart resets all transient state", () => {
    const round = new SneakyRound(() => 0.5); round.start(); advance(round, 30.1);
    assert.equal(round.snapshot.phase, "over"); assert.equal(round.snapshot.seconds, 0); assert(round.snapshot.dodges > 0);
    round.start(); assert.equal(round.snapshot.score, 0); assert.equal(round.snapshot.seconds, 30); assert.equal(round.snapshot.dodges, 0);
});

test("all seven quotas are achievable with warning reactions, freeze between levels, and finish once", () => {
    for (const random of [0, 0.5, 0.99]) {
        const round = new SneakyRound(() => random); round.start();
        for (let index = 0; index < SNEAKY_LEVELS.length; index++) {
            const config = SNEAKY_LEVELS[index];
            assert.equal(round.snapshot.level, index); assert.equal(round.snapshot.seconds, config.seconds);
            assert.equal(round.snapshot.levelShots, 0); assert.equal(round.snapshot.holding, false);
            // React 250 ms after each warning rather than with a frame-perfect bot.
            let warningFrames = 0;
            for (let frame = 0; frame < config.seconds * 120 + 10 && round.snapshot.phase === "running"; frame++) {
                const state = round.snapshot;
                warningFrames = state.gaze === "warning" ? warningFrames + 1 : 0;
                round.hold(state.gaze === "away" || state.gaze === "warning" && warningFrames < 30);
                round.update(1 / 120);
            }
            assert(round.snapshot.levelShots >= config.target, `${config.id} quota, rng ${random}`);
            assert.equal(round.snapshot.seconds, 0);
            assert.equal(Math.round(round.elapsed), SNEAKY_LEVELS.slice(0, index + 1).reduce((sum, item) => sum + item.seconds, 0));
            assert.equal(round.snapshot.completed, index + 1);
            assert.equal(round.snapshot.phase, index === SNEAKY_LEVELS.length - 1 ? "over" : "level-complete");
            const frozen = round.snapshot, elapsed = round.elapsed; advance(round, 10); round.hold(true);
            assert.deepEqual(round.snapshot, frozen); assert.equal(round.elapsed, elapsed);
            round.nextLevel();
        }
        assert(round.snapshot.score > SNEAKY_TOTAL_SHOTS);
        assert.equal(round.snapshot.completed, SNEAKY_LEVELS.length);
        round.start(); assert.equal(round.snapshot.level, 0); assert.equal(round.snapshot.completed, 0); assert.equal(round.elapsed, 0);
    }
});
test("meeting a quota never ends the timer, extra shots score, and quotas reset per level", () => {
    const round = new SneakyRound(() => 0.5); round.start();
    for (let frame = 0; frame < 3600 && round.snapshot.levelShots < SNEAKY_LEVELS[0].target; frame++) {
        round.hold(round.snapshot.gaze === "away"); round.update(1 / 120);
    }
    assert.equal(round.snapshot.levelShots, SNEAKY_LEVELS[0].target); assert.equal(round.snapshot.phase, "running"); assert(round.snapshot.seconds > 0);
    round.hold(false); advance(round, 3);
    for (let frame = 0; frame < 4000 && round.snapshot.phase === "running"; frame++) {
        round.hold(round.snapshot.gaze === "away"); round.update(1 / 120);
    }
    assert.equal(round.snapshot.phase, "level-complete"); assert(round.snapshot.score > SNEAKY_LEVELS[0].target);
    const previousScore = round.snapshot.score, frozen = round.snapshot;
    frozen.levelScores[0] = 999; assert.notEqual(round.snapshot.levelScores[0], 999);
    round.nextLevel(); assert.equal(round.snapshot.score, previousScore); assert.equal(round.snapshot.levelShots, 0);
    advance(round, SNEAKY_LEVELS[1].seconds + 0.1);
    assert.equal(round.snapshot.phase, "over"); assert.equal(round.snapshot.completed, 1);
    assert.equal(round.snapshot.score, previousScore, "previous-level surplus cannot pass the kitchen quota");
});
test("being caught after reaching the target still ends the run", () => {
    const round = new SneakyRound(() => 0.5); round.start();
    for (let frame = 0; frame < 3600 && round.snapshot.levelShots < SNEAKY_LEVELS[0].target; frame++) {
        round.hold(round.snapshot.gaze === "away"); round.update(1 / 120);
    }
    round.hold(true); advance(round, 10);
    assert.equal(round.snapshot.phase, "caught"); assert(round.snapshot.levelShots >= SNEAKY_LEVELS[0].target); assert.equal(round.snapshot.completed, 0);
});
test("shot targets rise from 10 to 25 with sufficient timers and unchanged warning windows", () => {
    assert.equal(SNEAKY_DIFFICULTY_MULTIPLIER, 1.5);
    assert.deepEqual(SNEAKY_LEVELS.map(level => level.target), [10, 13, 15, 18, 20, 23, 25]);
    assert.deepEqual(SNEAKY_LEVELS.map(level => level.seconds), [30, 36, 40, 44, 48, 54, 60]);
    assert.deepEqual(SNEAKY_V4_LEVELS.map(level => level.target), [5, 5, 6, 8, 9, 11, 12]);
    SNEAKY_LEVELS.forEach((level, index) => {
        const base = SNEAKY_BASE_LEVELS[index];
        assert.equal(level.warning, base.warning); assert.equal(level.away, base.away);
    });
});
test("POV sway grows gently with shots, alternates kick direction, and never accumulates or exceeds its cap", () => {
    const strength = shots => Math.abs(sneakySway(shots, 1).x);
    for (let shots = 1; shots < 100; shots++) assert(strength(shots + 1) > strength(shots));
    const zero = { x: 0, y: 0, yaw: 0, roll: 0 };
    assert.deepEqual(sneakySway(0, 10), zero); assert.deepEqual(sneakySway(50, 10, 9.8, true), zero);
    assert.deepEqual(sneakySway(NaN, 10), zero); assert.deepEqual(sneakySway(1, Infinity), zero);
    for (const shots of [1, 2, 10, 25, 100, 1000000]) {
        const kick = sneakySway(shots, 1, 0.8).x - sneakySway(shots, 1).x;
        assert(shots % 2 ? kick < 0 : kick > 0);
        for (let time = 0; time < 20; time += 0.03) {
            const sway = sneakySway(shots, time, Math.max(0, time - 0.2));
            assert(Math.abs(sway.x) < 0.047); assert(Math.abs(sway.y) <= 0.004);
            assert(Math.abs(sway.yaw) <= 0.004); assert(Math.abs(sway.roll) < 0.016);
        }
    }
    assert.deepEqual(sneakySway(25, 10, 9.8), sneakySway(25, 10, 9.8), "paused time gives the same offset, not extra drift");
    assert.deepEqual(sneakySway(0, 0), zero, "restarting clears sway");
});

test("each level has distinct scenery and only the selected setting is visible", () => {
    const scene = new THREE.Scene(), settings = createSneakySettings(scene);
    for (const level of SNEAKY_LEVELS) {
        settings.set(level.id); settings.animate(2, true); scene.updateMatrixWorld(true);
        const visible = scene.children.filter(child => child.visible);
        assert.equal(visible.length, 1); assert.equal(visible[0].name, `setting-${level.id}`);
        let meshes = 0;
        visible[0].traverse(object => {
            if (!(object instanceof THREE.Mesh)) return;
            meshes++; const bounds = new THREE.Box3().setFromObject(object);
            assert(bounds.min.toArray().every(Number.isFinite)); assert(bounds.max.toArray().every(Number.isFinite));
        });
        assert(level.id === "living" ? meshes === 0 : meshes >= 6);
    }
    const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>();
    scene.traverse(object => { if (object instanceof THREE.Mesh) { geometries.add(object.geometry); materials.add(object.material as THREE.Material); } });
    geometries.forEach(item => item.dispose()); materials.forEach(item => item.dispose());
});
test("invalid deltas are ignored and long frames are bounded", () => {
    const round = new SneakyRound(); round.start();
    for (const dt of [NaN, Infinity, -1, 0]) round.update(dt);
    assert.equal(round.elapsed, 0); round.update(100); assert(Math.abs(round.elapsed - 0.1) < 1e-8);
});
test("Autos scenery moves past both windows, loops offscreen, and leaves cabin geometry fixed", () => {
    const scene = new THREE.Scene(), settings = createSneakySettings(scene); settings.set("car");
    const near = scene.getObjectByName("car-roadside-near")!, far = scene.getObjectByName("car-roadside-far")!;
    const cabin = settings.obstacles.car.map(object => object.position.clone());
    settings.animate(0, true); const nearStart = near.children[0].position.clone(), farStart = far.children[0].position.clone();
    settings.animate(0.5, false);
    assert.equal(near.children[0].position.z - nearStart.z, 4);
    assert.equal(far.children[0].position.z - farStart.z, 4, "road keeps moving while she looks over");
    assert(Math.abs(nearStart.x) < Math.abs(farStart.x), "far scenery supplies depth-based parallax");
    for (const time of [0, 1, 7.49, 7.5, 60, 10000]) {
        settings.animate(time, true);
        const positions = [...near.children, ...far.children].map(object => object.position.clone());
        for (const position of positions) { assert(position.z >= -48 && position.z < 12); assert(Math.abs(position.x) >= 3.1); }
        settings.animate(time, false);
        assert.deepEqual([...near.children, ...far.children].map(object => object.position), positions, "unchanged game time freezes scenery without drift");
        assert.deepEqual(settings.obstacles.car.map(object => object.position), cabin);
    }
    const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>();
    scene.traverse(object => { if (object instanceof THREE.Mesh) { geometries.add(object.geometry); materials.add(object.material as THREE.Material); } });
    geometries.forEach(item => item.dispose()); materials.forEach(item => item.dispose());
});
test("character animation clears major furniture and raised beds in all seven settings", () => {
    const scene = new THREE.Scene(), actors = createSneakyRoom(scene), settings = createSneakySettings(scene);
    const round = new SneakyRound(); round.start();
    for (const [level, config] of SNEAKY_LEVELS.entries()) {
        settings.set(config.id); actors.interior.visible = config.id === "living";
        const solids = config.id === "living" ? actors.sofaClearance : settings.obstacles[config.id];
        assert(solids.length, `${config.id} must have clearance checks`);
        for (let frame = 0; frame <= 120; frame++) {
            const time = frame / 12, attention = frame / 120;
            for (const mode of ["working", "warning", "caught"]) {
                const caught = mode === "caught", working = mode === "working";
                const state = { ...round.snapshot, level, phase: caught ? "caught" as const : "running" as const, gaze: working ? "away" as const : "warning" as const, tension: working ? 0 : attention };
                const turn = working ? 0 : attention;
                poseSneakyCharacter(actors, state, config.id === "car" ? -1.9 * turn : -1.1 + turn * 1.35, time, true);
                placeSneakyCharacter(actors, config.id, working ? 0 : attention, time, working);
                settings.animate(time, working); scene.updateMatrixWorld(true);
                for (const part of [actors.torso, actors.head, actors.questionArm, actors.leftArm, actors.seatedLegs.visible ? actors.seatedLegs : actors.standingLegs]) {
                    part.traverse(mesh => {
                        if (!(mesh instanceof THREE.Mesh)) return;
                        if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
                        const bounds = new OBB().fromBox3(mesh.geometry.boundingBox!).applyMatrix4(mesh.matrixWorld);
                        for (const solid of solids) {
                            solid.traverse(furniture => {
                                if (!(furniture instanceof THREE.Mesh)) return;
                                if (!furniture.geometry.boundingBox) furniture.geometry.computeBoundingBox();
                                const other = new OBB().fromBox3(furniture.geometry.boundingBox!).applyMatrix4(furniture.matrixWorld);
                                assert(!bounds.intersectsOBB(other), `${config.id}: body intersects furniture at frame ${frame}, caught=${caught}, part=${part === actors.head ? "head" : part === actors.torso ? "torso" : part === actors.questionArm ? "arm" : "legs"}`);
                            });
                        }
                    });
                }
            }
        }
        const feet = new THREE.Box3().setFromObject(actors.seatedLegs.visible ? actors.seatedLegs : actors.standingLegs);
        const floor = config.id === "living" ? 0.014 : config.id === "garden" ? -0.045 : -0.04;
        assert(Math.abs(feet.min.y - floor) < 0.005, `${config.id} feet should rest on the floor`);
    }
    const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>();
    scene.add(actors.hand); scene.traverse(object => { if (object instanceof THREE.Mesh) { geometries.add(object.geometry); (Array.isArray(object.material) ? object.material : [object.material]).forEach(material => materials.add(material)); } });
    geometries.forEach(item => item.dispose()); materials.forEach(item => item.dispose());
});
test("Elutuba restores the seated phone pose and Koristuspäev is a separate standing room", () => {
    const scene = new THREE.Scene(), actors = createSneakyRoom(scene), settings = createSneakySettings(scene);
    assert.deepEqual(SNEAKY_LEVELS.map(level => level.name), ["Elutuba", "Koristuspäev", "Köök", "Aed", "Autos", "Toidupood", "Ema sünnipäev"]);
    placeSneakyCharacter(actors, "living", 0, 1, true);
    assert(actors.seatedLegs.visible); assert(!actors.standingLegs.visible); assert(actors.phone.visible);
    assert.equal(actors.person.position.z, -1.95);
    settings.set("living"); assert(!scene.getObjectByName("setting-cleaning")!.visible);
    placeSneakyCharacter(actors, "cleaning", 0, 1, true); settings.set("cleaning");
    assert(!actors.seatedLegs.visible); assert(actors.standingLegs.visible); assert(!actors.phone.visible);
    assert(scene.getObjectByName("setting-cleaning")!.visible);
    const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>();
    scene.add(actors.hand); scene.traverse(object => { if (object instanceof THREE.Mesh) { geometries.add(object.geometry); (Array.isArray(object.material) ? object.material : [object.material]).forEach(material => materials.add(material)); } });
    geometries.forEach(item => item.dispose()); materials.forEach(item => item.dispose());
});
test("local record is independent, monotonic and tolerant of unavailable storage", () => {
    const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage"); let stored = "7";
    try {
        Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => stored, setItem: (_key: string, value: string) => { stored = value; } } });
        assert.equal(readSneakyBest(), 7); assert.equal(saveSneakyBest(2), 7); assert.equal(saveSneakyBest(10), 10);
        stored = "NaN"; assert.equal(readSneakyBest(), 0); assert.equal(saveSneakyBest(-9), 0);
        Object.defineProperty(globalThis, "localStorage", { configurable: true, get() { throw new Error("blocked"); } });
        assert.equal(readSneakyBest(), 0); assert.equal(saveSneakyBest(4), 4);
    } finally { if (previous) Object.defineProperty(globalThis, "localStorage", previous); else Reflect.deleteProperty(globalThis, "localStorage"); }
});

test("character expressions keep facial geometry in proportion and react to being caught", () => {
    const scene = new THREE.Scene(), actors = createSneakyRoom(scene), round = new SneakyRound(() => 0.5);
    round.start();
    for (const phase of ["ready", "running", "paused", "caught", "over"] as const) {
        const state = { ...round.snapshot, phase, gaze: "watching" as const, tension: 1 };
        poseSneakyCharacter(actors, state, 0.25, 2, true); scene.updateMatrixWorld(true);
        const mouth = new THREE.Box3().setFromObject(actors.mouth).getSize(new THREE.Vector3());
        assert(mouth.x < 0.1 && mouth.y < 0.1 && mouth.z < 0.1, "mouth must stay inside the face");
        assert.equal(actors.questionArm.rotation.z, phase === "caught" ? 1.5 : 0.12);
        assert.equal(actors.head.rotation.y, 0.25);
    }
    const materials = new Set<THREE.Material>(), geometries = new Set<THREE.BufferGeometry>();
    scene.add(actors.hand);
    scene.traverse(object => { if (object instanceof THREE.Mesh) { geometries.add(object.geometry); (Array.isArray(object.material) ? object.material : [object.material]).forEach(material => materials.add(material)); } });
    materials.forEach(value => value.dispose()); geometries.forEach(value => value.dispose());
});
