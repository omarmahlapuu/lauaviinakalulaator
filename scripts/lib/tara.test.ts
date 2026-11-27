import assert from "node:assert/strict";
import { test } from "node:test";
import { TaraRound, TARA_BIN, TARA_SAFE, safeTaraDrop, taraVelocity } from "../../src/game/taraRound";
import { readTaraBest, saveTaraBest } from "../../src/game/taraScores";
const advance = (game: TaraRound, seconds: number) => { for (let i = 0; i < Math.ceil(seconds * 120); i++) game.update(1 / 120); };
const settle = (game: TaraRound) => { for (let i = 0; i < 500 && game.snapshot.mode === "flight"; i++) game.update(1 / 120); };
function basket(game: TaraRound) {
    game.flick(0, 0.42); assert(game.body);
    game.body.position.set(0, 1.1, game.bin.position.z); game.body.velocity.set(0, -2, 0); game.body.angularVelocity.setZero(); game.body.quaternion.set(0, 0, 0, 1);
    advance(game, 0.15);
}
test("round starts fresh, queues real chasers with vodka only after the first three", () => {
    const game = new TaraRound(() => 0.5);
    assert.equal(game.flick(0, 0.42), false); game.start();
    assert.equal(game.snapshot.current, "limpa"); assert.deepEqual(game.snapshot.upcoming, ["arctic", "arctic", "vodka"]);
    assert.equal(game.snapshot.total, 15); assert.equal(game.snapshot.distance, 5.5); game.dispose();
});
test("a real Cannon flight drops the first bottle into the opening once", () => {
    const game = new TaraRound(() => 0); game.start(); assert(game.flick(0, 0.42));
    settle(game); assert.equal(game.snapshot.recycled, 1); assert.equal(game.snapshot.score, 10);
    assert.equal(game.snapshot.mistakes, 0); assert.equal(game.drainEvents().filter(event => event.type === "score").length, 1);
    advance(game, 0.3); assert.equal(game.snapshot.score, 10); game.dispose();
});
test("a real side-wall collision earns a 2x bank-shot multiplier", () => {
    const game = new TaraRound(() => 0); game.start(); game.flick(46, 0.7); settle(game);
    assert.equal(game.snapshot.score, 20); assert.equal(game.snapshot.banks, 1);
    assert(game.drainEvents().some(event => event.type === "bank")); game.dispose();
});
test("short aiming guide follows real wall rebounds without revealing the landing", () => {
    for (const angle of [-65, -46, 0, 46, 65]) {
        const game = new TaraRound(() => 0); game.start();
        const before = game.snapshot, bodyCount = game.world.bodies.length;
        const points = game.preview(angle, 0.7);
        assert.deepEqual(game.snapshot, before); assert.equal(game.body, null);
        assert.equal(game.durationMs, 0); assert.equal(game.world.bodies.length, bodyCount);
        assert.deepEqual(game.drainEvents(), []);
        const bank = points.findIndex(point => point.bounced);
        if (angle === 0) assert.equal(bank, -1);
        else {
            assert(bank > 0);
            const last = points.at(-1)!;
            assert(Math.abs(last.x) < Math.abs(points[bank].x), "guide turns away from wall");
        }
        game.flick(angle, 0.7);
        let pointIndex = 1;
        for (let step = 1; step <= 113; step++) {
            game.update(1 / 120);
            const bankEvent = game.drainEvents().some(event => event.type === "bank");
            if ((step % 3 === 0 || bankEvent) && pointIndex < points.length) {
                const point = points[pointIndex++];
                assert(Math.hypot(game.body!.position.x-point.x, game.body!.position.y-point.y, game.body!.position.z-point.z) < 1e-8);
            }
            if(pointIndex === points.length) break;
        }
        assert.equal(pointIndex, points.length);
        assert(game.durationMs <= 950);
        assert.equal(game.snapshot.mode, "flight");
        const repeat = game.preview(angle, 0.7); assert.deepEqual(repeat, points);
        game.dispose();
    }
});
test("overshooting or missing the bin costs one life, not a basket", () => {
    const game = new TaraRound(); game.start(); game.flick(0, 0.9); settle(game);
    assert.equal(game.snapshot.recycled, 0); assert.equal(game.snapshot.mistakes, 1); assert.equal(game.snapshot.score, 0); game.dispose();
});
test("hitting the bin at floor level cannot score through its side", () => {
    const game = new TaraRound(); game.start(); game.flick(0, 0.42);
    game.body!.position.set(0, 0.4, game.bin.position.z); game.body!.velocity.setZero(); settle(game);
    assert.equal(game.snapshot.recycled, 0); assert.equal(game.snapshot.mistakes, 1); game.dispose();
});
test("the bin retreats after a recycled item and never moves past its limit", () => {
    const game = new TaraRound(() => 0); game.start(); basket(game); const before = game.bin.position.z;
    advance(game, 1); assert(game.bin.position.z < before); assert.equal(game.snapshot.distance, 5.76); assert(game.bin.position.z >= TARA_BIN.farZ); game.dispose();
});
test("a full queue can be completed, safely setting aside all three vodkas", () => {
    for (const random of [0, 0.5, 0.99]) {
        const game = new TaraRound(() => random); game.start();
        for (let i = 0; i < 15; i++) {
            if (game.snapshot.current === "vodka") { assert(game.placeAside()); advance(game, 0.6); }
            else { game.flick(0, 0.42 + game.snapshot.recycled * 0.026); settle(game); }
            if (i < 14) advance(game, 1);
        }
        assert.equal(game.snapshot.phase, "over"); assert.equal(game.snapshot.reason, "complete"); assert.equal(game.snapshot.recycled, 12);
        assert.equal(game.snapshot.saved, 3); assert.equal(game.snapshot.score, 165); assert.equal(game.snapshot.mistakes, 0); game.dispose();
    }
});
test("throwing vodka is a mistake, while gentle placement is rewarded", () => {
    const game = new TaraRound(() => 0); game.start();
    for (let i = 0; i < 3; i++) { basket(game); advance(game, 1); }
    assert.equal(game.snapshot.current, "vodka"); const score = game.snapshot.score;
    game.flick(0, 0.42); settle(game); assert.equal(game.snapshot.mistakes, 1); assert.equal(game.snapshot.saved, 0); assert.equal(game.snapshot.score, score); game.dispose();
});
test("three wrong placements end the round and no further action can change it", () => {
    const game = new TaraRound(() => 0); game.start();
    for (let i = 0; i < 3; i++) { game.placeAside(); if (i < 2) advance(game, 1); }
    assert.equal(game.snapshot.phase, "over"); assert.equal(game.snapshot.reason, "mistakes");
    const frozen = game.snapshot; game.flick(0, 0.42); game.placeAside(); advance(game, 5); assert.deepEqual(game.snapshot, frozen); game.dispose();
});
test("pause freezes physics and result transitions; resume does not make a second throw", () => {
    const game = new TaraRound(); game.start(); game.flick(0, 0.42); advance(game, 0.2); game.pause();
    const position = game.body!.position.clone(); advance(game, 5); assert.deepEqual(game.body!.position, position); assert.equal(game.flick(0, 0.42), false);
    game.resume(); settle(game); assert.equal(game.snapshot.recycled, 1); game.dispose();
});
test("overlapping throws and malformed aim inputs are rejected", () => {
    const game = new TaraRound(); game.start();
    assert.equal(game.flick(NaN, 0.4), false); assert.equal(game.flick(0, Infinity), false);
    assert(game.flick(0, 0.42)); const body = game.body; assert.equal(game.flick(30, 0.8), false); assert.equal(game.placeAside(), false); assert.equal(game.body, body); game.dispose();
});
test("safe drops require the correct zone and a gentle finite release", () => {
    assert(safeTaraDrop(TARA_SAFE.x, TARA_SAFE.z, 0.4));
    for (const [x, z, speed] of [[0, 3.7, 0], [2.15, -1, 0], [2.15, 3.7, 2], [NaN, 3.7, 0], [2.15, 3.7, -1]]) assert.equal(safeTaraDrop(x, z, speed), false);
});
test("restarting clears bodies, queue state and score without accumulating colliders", () => {
    const game = new TaraRound(); const bodies = game.world.bodies.length; game.start(); game.flick(0, 0.42); game.start();
    assert.equal(game.world.bodies.length, bodies); assert.equal(game.body, null); assert.equal(game.snapshot.score, 0); assert.equal(game.snapshot.completed, 0); game.dispose(); assert.equal(game.world.bodies.length, 0);
});
test("velocity is bounded and invalid time deltas cannot corrupt physics", () => {
    const velocity = taraVelocity(1000, 1000); assert(velocity.length() < 12); assert(velocity.z < 0);
    const game = new TaraRound(); game.start(); game.flick(0, 0.42); const point = game.body!.position.clone();
    for (const delta of [NaN, Infinity, -1, 0]) game.update(delta); assert.deepEqual(game.body!.position, point); game.dispose();
});
test("local records stay independent and tolerate blocked/invalid storage", () => {
    const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage"); let value = "4";
    try {
        Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => value, setItem: (_key: string, next: string) => { value = next; } } });
        assert.equal(saveTaraBest(2), 4); assert.equal(saveTaraBest(50), 50); value = "garbage"; assert.equal(readTaraBest(), 0);
        Object.defineProperty(globalThis, "localStorage", { configurable: true, get() { throw new Error("blocked"); } }); assert.equal(readTaraBest(), 0); assert.equal(saveTaraBest(20), 20);
    } finally { if (previous) Object.defineProperty(globalThis, "localStorage", previous); else Reflect.deleteProperty(globalThis, "localStorage"); }
});
