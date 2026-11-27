import assert from "node:assert/strict";
import { test } from "node:test";
import { TaraRound, TARA_BIN, TARA_SAFE, safeTaraDrop, taraVelocity } from "../../src/game/taraRound";
import { readTaraBest, saveTaraBest } from "../../src/game/taraScores";
import { taraDifficulty, taraVodkaCount, TARA_LEVEL_TARGET } from "../../src/game/taraCatalog";
import { boundedTaraAim, taraAimFromStick, taraStickFromAim } from "../../src/game/taraAim";
import * as THREE from "three";
import { createTaraBasket } from "../../src/three/taraBasket";
const advance = (game: TaraRound, seconds: number) => { for (let i = 0; i < Math.ceil(seconds * 120); i++) game.update(1 / 120); };
const settle = (game: TaraRound) => { for (let i = 0; i < 500 && game.snapshot.mode === "flight"; i++) game.update(1 / 120); };
test("inverted analogue aim covers both full slider ranges and round-trips without moving outside the pad", () => {
    assert.deepEqual(taraAimFromStick(0,0),{angle:0,power:55});
    assert.deepEqual(taraAimFromStick(1,0),{angle:-65,power:55});
    assert.deepEqual(taraAimFromStick(-1,0),{angle:65,power:55});
    assert.deepEqual(taraAimFromStick(0,-1),{angle:0,power:10});
    assert.deepEqual(taraAimFromStick(0,1),{angle:0,power:100});
    for(let angle=-65;angle<=65;angle+=13)for(let power=10;power<=100;power+=15) {
        const aim={angle,power},point=taraStickFromAim(aim);
        assert(Math.hypot(point.x,point.y)<=1+1e-12);
        assert.deepEqual(taraAimFromStick(point.x,point.y),aim);
    }
    assert.deepEqual(taraAimFromStick(999,-999),{angle:-65,power:10});
    assert.deepEqual(taraAimFromStick(NaN,0),{angle:0,power:42});
    assert.deepEqual(boundedTaraAim(-1000,1000),{angle:-65,power:100});
    assert.deepEqual(boundedTaraAim(Infinity,NaN),{angle:0,power:42});
});
test("Laudur basket has an open mouth, fits three bottles and batches its lattice", () => {
    const basket=createTaraBasket(),geometries=new Set<THREE.BufferGeometry>(),materials=new Set<THREE.Material>();
    try {
        basket.group.updateMatrixWorld(true);
        const size=new THREE.Box3().setFromObject(basket.group).getSize(new THREE.Vector3());
        assert(size.x>1.3&&size.x<1.5);assert(size.z>1.4&&size.z<1.7);assert(size.y>.6&&size.y<.9);
        let meshes=0,instances=0;
        basket.group.traverse(object=>{if(object instanceof THREE.Mesh)meshes++;if(object instanceof THREE.InstancedMesh)instances+=object.count;});
        assert(meshes<=18);assert(instances>=40);
        for(const x of [-.34,0,.34]) {
            const ray=new THREE.Raycaster(new THREE.Vector3(TARA_SAFE.x+x,2,TARA_SAFE.z+.16),new THREE.Vector3(0,-1,0));
            const hit=ray.intersectObject(basket.group,true)[0];assert(hit);assert(hit.point.y<.2,"basket opening must not be capped");
            const bottle=new THREE.Mesh(new THREE.BoxGeometry(.24,.82,.24),new THREE.MeshBasicMaterial());
            bottle.position.set(x,TARA_SAFE.y,.16);basket.contents.add(bottle);
        }
        assert.equal(basket.contents.children.length,3);
        basket.trim.color.setHex(0x287253);assert.equal(basket.trim.color.getHex(),0x287253);
    } finally {
        basket.group.traverse(object=>{if(object instanceof THREE.Mesh){geometries.add(object.geometry);for(const material of Array.isArray(object.material)?object.material:[object.material])materials.add(material);}});
        geometries.forEach(geometry=>geometry.dispose());materials.forEach(material=>material.dispose());
    }
});
function basket(game: TaraRound) {
    game.flick(0, 0.42); assert(game.body);
    game.body.position.set(game.bin.position.x, 1.1, game.bin.position.z); game.body.velocity.set(game.bin.velocity.x, -2, game.bin.velocity.z); game.body.angularVelocity.setZero(); game.body.quaternion.set(0, 0, 0, 1);
    advance(game, 0.15);
}
function reachLevel(game: TaraRound, level: number) {
    for(let item=0;game.snapshot.level<level&&item<level*8;item++) {
        if(game.snapshot.current === "vodka") {game.placeAside();advance(game,0.6);}else basket(game);
        advance(game,1);game.drainEvents();
    }
    assert.equal(game.snapshot.level,level);
}
test("round starts fresh, queues real chasers with vodka only after the first three", () => {
    const game = new TaraRound(() => 0.5);
    assert.equal(game.flick(0, 0.42), false); game.start();
    assert.equal(game.snapshot.current, "limpa"); assert.deepEqual(game.snapshot.upcoming, ["arctic", "arctic", "vodka"]);
    assert.equal(game.snapshot.level, 1); assert.equal(game.snapshot.distance, 5.5); game.dispose();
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
test("five recycled chasers advance a level, while saved vodka does not count towards the target", () => {
    const game = new TaraRound(() => 0); game.start();
    while (game.snapshot.recycled < TARA_LEVEL_TARGET) {
        if(game.snapshot.current === "vodka") { game.placeAside(); advance(game, 0.6); }
        else basket(game);
        assert.equal(game.snapshot.level, 1);
        advance(game, 1);
    }
    assert.equal(game.snapshot.level, 2); assert.equal(game.snapshot.saved, 1);
    assert(game.bin.position.z < TARA_BIN.startZ); assert(game.bin.position.x < 0);
    assert.equal(game.drainEvents().filter(event=>event.type === "level").length, 1); game.dispose();
});
test("every successful throw repositions the bin, including after it reaches the back limit", () => {
    const game=new TaraRound(()=>0);game.start();
    for(let recycled=1;recycled<=7;recycled++) {
        if(game.snapshot.current==="vodka"){game.placeAside();advance(game,1.3);}
        const before=game.bin.position.clone();basket(game);advance(game,1.2);
        assert.equal(game.snapshot.recycled,recycled);
        assert(Math.abs(game.bin.position.x-before.x)>.35);
        assert(game.bin.position.z<before.z);
        assert(recycled%2?game.bin.position.x<0:game.bin.position.x>0);
    }
    const far=taraDifficulty(10,50),next=taraDifficulty(10,51);
    assert.equal(far.z,TARA_BIN.farZ);assert.equal(next.z,TARA_BIN.farZ);
    assert(far.lane>0&&next.lane<0);
    game.dispose();
});
test("the rolling queue continues past 15 items and many levels without accumulating bodies", () => {
    for (const random of [0, 0.5, 0.99]) {
        const game = new TaraRound(() => random); game.start(); const bodies = game.world.bodies.length;
        for (let i = 0; i < 90; i++) {
            if (game.snapshot.current === "vodka") { assert(game.placeAside()); advance(game, 0.6); }
            else basket(game);
            assert.equal(game.snapshot.completed, i+1);
            advance(game, 1); game.drainEvents();
            assert.equal(game.snapshot.upcoming.length, 3);
            assert(game.world.bodies.length <= bodies + 1);
            assert(Math.abs(game.bin.position.x) <= 2.1); assert(game.bin.position.z >= TARA_BIN.farZ);
        }
        assert.equal(game.snapshot.phase, "running"); assert.equal(game.snapshot.reason, null);
        assert.equal(game.snapshot.recycled, 72); assert.equal(game.snapshot.saved, 18);
        assert.equal(game.snapshot.level, 15); assert.equal(game.snapshot.score, 990); assert.equal(game.snapshot.mistakes, 0);
        assert.equal(Reflect.get(game, "queue").length, 4); game.dispose();
    }
});
test("difficulty starts movement at level three, grows gently, and stays within reachable walls", () => {
    assert.equal(taraDifficulty(1).amplitude, 0); assert.equal(taraDifficulty(2).speed, 0);
    assert(taraDifficulty(3).amplitude > 0 && taraDifficulty(3).amplitude < 0.4);
    for(let level=2;level<=500;level++) {
        const previous=taraDifficulty(level-1), current=taraDifficulty(level);
        assert(current.z<=previous.z && current.z>=TARA_BIN.farZ);
        assert(current.amplitude>=previous.amplitude && current.amplitude<=2.1);
        assert(current.speed>=previous.speed && current.speed<=2.4);
        assert(current.amplitude + TARA_BIN.radius < 3);
    }
    for(let completed=0;completed<=200;completed++) {
        const actual=Array.from({length:completed},(_,i)=>[3,8,12].includes(i%15)).filter(Boolean).length;
        assert.equal(taraVodkaCount(completed),actual);
    }
});
test("moving bin travels both ways, freezes on pause, and its preview uses the same future motion", () => {
    const game = new TaraRound(() => 0); game.start();
    reachLevel(game,3);
    let left=false,right=false;
    for(let i=0;i<1800;i++) {game.update(1/120);left ||= game.bin.velocity.x<-.03;right ||=game.bin.velocity.x>.03;}
    assert(left&&right);
    const position=game.bin.position.clone(), duration=game.durationMs;
    game.pause();advance(game,3);assert.deepEqual(game.bin.position,position);assert.equal(game.durationMs,duration);
    game.resume(); const points=game.preview(46,0.7);
    assert.deepEqual(game.bin.position,position); assert.equal(game.durationMs,duration);
    game.flick(46,0.7);let index=1;
    for(let step=1;step<=113;step++) {
        game.update(1/120);const bank=game.drainEvents().some(event=>event.type==="bank");
        if((step%3===0||bank)&&index<points.length) {
            const p=points[index++];assert(Math.hypot(game.body!.position.x-p.x,game.body!.position.y-p.y,game.body!.position.z-p.z)<1e-8);
        }
        if(index===points.length)break;
    }
    assert.equal(index,points.length);game.start();assert.equal(game.snapshot.level,1);assert.equal(game.bin.position.x,0);
    advance(game,3);assert.equal(game.bin.position.x,0);game.dispose();
});
test("a real throw can score against the moving bin, but the old center cannot score through its side", () => {
    const game = new TaraRound(() => 0); game.start();reachLevel(game,3);
    if(game.snapshot.current === "vodka") {game.placeAside();advance(game,1.3);}
    const recycled=game.snapshot.recycled;
    game.flick(8,0.6);settle(game);assert.equal(game.snapshot.recycled,recycled+1);
    advance(game,1);reachLevel(game,10);
    if(game.snapshot.current === "vodka") {game.placeAside();advance(game,1.3);}
    for(let step=0;step<1000&&Math.abs(game.bin.position.x)<1.15;step++)game.update(1/120);
    assert(Math.abs(game.bin.position.x)>=1.15);
    const before=game.snapshot.recycled;
    game.flick(0,0.42);game.body!.position.set(0,1.1,game.bin.position.z);game.body!.velocity.set(0,-2,0);game.body!.angularVelocity.setZero();
    settle(game);assert.equal(game.snapshot.recycled,before);assert.equal(game.snapshot.mistakes,1);game.dispose();
});
test("throwing vodka is a mistake, while gentle placement is rewarded", () => {
    for(const choice of ["throw","save"]) {
        const game = new TaraRound(() => 0); game.start();
        for (let i = 0; i < 3; i++) { basket(game); advance(game, 1); }
        game.drainEvents();assert.equal(game.snapshot.current, "vodka"); const score = game.snapshot.score;
        if(choice==="throw") {
            assert(game.flick(0,0.42));assert.equal(game.snapshot.mode,"flight");assert(game.body!.velocity.length()>0);
            // Even an early entry through the mouth must never recycle vodka.
            game.body!.position.set(game.bin.position.x,1.1,game.bin.position.z);game.body!.velocity.set(game.bin.velocity.x,-2,game.bin.velocity.z);
            advance(game,.15);assert.equal(game.snapshot.recycled,3);assert.equal(game.snapshot.score,score);
            settle(game);assert.equal(game.snapshot.mistakes,1);assert.equal(game.snapshot.saved,0);assert.equal(game.snapshot.score,score);
            assert.equal(game.drainEvents().filter(event=>event.type==="danger").length,1);
            advance(game,2);assert.equal(game.snapshot.mistakes,1);assert.equal(game.snapshot.completed,4);
        } else {
            assert(game.placeAside());advance(game,.6);assert.equal(game.snapshot.saved,1);assert.equal(game.snapshot.mistakes,0);assert.equal(game.snapshot.score,score+15);
        }
        game.dispose();
    }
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
