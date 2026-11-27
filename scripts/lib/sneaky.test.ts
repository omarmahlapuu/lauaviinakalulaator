import assert from "node:assert/strict";
import { test } from "node:test";
import { SneakyRound } from "../../src/game/sneakyRound";
import { readSneakyBest, saveSneakyBest } from "../../src/game/sneakyScores";
import * as THREE from "three";
import { createSneakyRoom, poseSneakyCharacter } from "../../src/three/sneakyRoom";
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
    const round = new SneakyRound(() => 0.5); round.start(); round.hold(true); advance(round, 4.5);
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
test("a safe round ends at 45 seconds, restart resets all transient state", () => {
    const round = new SneakyRound(() => 0.5); round.start(); advance(round, 45.1);
    assert.equal(round.snapshot.phase, "over"); assert.equal(round.snapshot.seconds, 0); assert(round.snapshot.dodges > 0);
    round.start(); assert.equal(round.snapshot.score, 0); assert.equal(round.snapshot.seconds, 45); assert.equal(round.snapshot.dodges, 0);
});
test("invalid deltas are ignored and long frames are bounded", () => {
    const round = new SneakyRound(); round.start();
    for (const dt of [NaN, Infinity, -1, 0]) round.update(dt);
    assert.equal(round.elapsed, 0); round.update(100); assert(Math.abs(round.elapsed - 0.1) < 1e-8);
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
