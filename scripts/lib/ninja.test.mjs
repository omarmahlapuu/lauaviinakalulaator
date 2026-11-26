import assert from "node:assert/strict";
import { before, after, test } from "node:test";
import { createServer } from "vite";
import { createServer as createHttpServer } from "node:http";
import Matter from "matter-js";

let server, NinjaRound, ROUND_SECONDS, readNinjaBest, saveNinjaBest;
before(async () => {
    server = await createServer({ server:{ middlewareMode:true, hmr:{ server:createHttpServer() } }, appType:"custom" });
    ({ NinjaRound, ROUND_SECONDS } = await server.ssrLoadModule("/src/game/ninjaRound.ts"));
    ({ readNinjaBest, saveNinjaBest } = await server.ssrLoadModule("/src/game/ninjaScores.ts"));
});
after(async () => { await server?.close(); });
const round = () => { const game = new NinjaRound(800,600,() => 0.5); game.start(); return game; };
const target = (game,kind,x,y=250) => {
    const item = game.launch(kind,x); Matter.Body.setPosition(item.body,{x,y}); Matter.Body.setAngle(item.body,0); return item;
};

test("a continuous swipe catches crossed bottles even when neither endpoint touches one", () => {
    const game = round(); target(game,"limpa",200);
    game.slice({x:100,y:250},{x:300,y:250},1);
    assert.equal(game.snapshot.score,10); assert.equal(game.targets.size,0);
    assert.equal(game.drainEvents()[0].type,"slice");
    game.slice({x:100,y:250},{x:300,y:250},1); assert.equal(game.snapshot.score,10);
    game.dispose();
});

test("multiple cuts in a swipe build combos, but a fresh swipe starts at base points", () => {
    const game = round();
    for(const [kind,x] of [["limpa",200],["arctic",400],["mahl",600]])target(game,kind,x);
    game.slice({x:100,y:250},{x:700,y:250},1);
    assert.equal(game.snapshot.score,45); assert.equal(game.snapshot.combo,3); assert.equal(game.snapshot.bestCombo,3);
    assert.deepEqual(game.drainEvents().map(event=>event.points),[10,15,20]);
    target(game,"mahl",400); game.slice({x:400,y:250},{x:400,y:250},2);
    assert.equal(game.snapshot.score,55); assert.equal(game.snapshot.combo,1); game.dispose();
});

test("holding the pointer cannot keep a stale combo indefinitely", () => {
    const game = round();target(game,"limpa",200);game.slice({x:200,y:250},{x:200,y:250},1);
    for(let i=0;i<26;i++)game.update(1/60);
    target(game,"mahl",400);game.slice({x:400,y:250},{x:400,y:250},1);
    assert.equal(game.snapshot.score,20);assert.equal(game.snapshot.combo,1);game.dispose();
});

test("vodka costs a life, never awards points, and three mistakes end input", () => {
    const game = round();
    for(let i=0;i<3;i++){target(game,"vodka",400);game.slice({x:400,y:250},{x:400,y:250},i);}
    assert.equal(game.snapshot.score,0);assert.equal(game.snapshot.mistakes,3);
    assert.equal(game.snapshot.phase,"over");assert.equal(game.snapshot.reason,"mistakes");
    assert(game.drainEvents().every(event=>event.type==="danger"));
    target(game,"limpa",400);game.slice({x:400,y:250},{x:400,y:250},4);assert.equal(game.snapshot.score,0);game.dispose();
});

test("a vodka in the middle of a combo is processed in swipe order and breaks the chain", () => {
    const game = round();target(game,"limpa",200);target(game,"vodka",400);target(game,"mahl",600);
    game.slice({x:100,y:250},{x:700,y:250},1);
    assert.equal(game.snapshot.score,20);assert.equal(game.snapshot.mistakes,1);assert.equal(game.snapshot.combo,1);game.dispose();
});

test("missed chasers cost lives, missed vodka is safe, and each miss is counted once", () => {
    const game = round();
    for(const [kind,x] of [["vodka",100],["limpa",300],["arctic",500],["mahl",700]]) {
        const item=target(game,kind,x,900);Matter.Body.setVelocity(item.body,{x:0,y:5});
    }
    game.update(1/60);assert.equal(game.snapshot.mistakes,3);assert.equal(game.snapshot.phase,"over");
    assert.equal(game.drainEvents().filter(event=>event.type==="miss").length,3);
    game.update(1);assert.equal(game.snapshot.mistakes,3);game.dispose();
});

test("Matter.js launches objects upward and gravity brings them back down", () => {
    const game = round(), item=game.launch("limpa",400), start=item.body.position.y;
    game.update(1/60);assert(item.body.position.y<start);
    let falling=false;
    for(let i=0;i<120;i++){game.update(1/60);if(item.body.velocity.y>0){falling=true;break;}}
    assert(falling);game.dispose();
});

test("pausing freezes physics and time, and resize preserves target coordinates", () => {
    const game = round(),item=target(game,"mahl",400,300);game.pause();const before=game.snapshot;
    game.update(10);game.slice({x:400,y:300},{x:400,y:300},1);
    assert.deepEqual(game.snapshot,before);assert.equal(item.body.position.y,300);
    game.resize(400,900);assert.equal(item.body.position.x,200);assert.equal(item.body.position.y,450);
    game.resume();game.update(1/60);assert.notEqual(item.body.position.y,450);game.dispose();
});

test("the 45-second limit ends a successful round and restart clears everything", () => {
    const game = round();
    for(let i=0;i<ROUND_SECONDS*60+2;i++){
        Matter.Composite.clear(game.physics.world,false);game.targets.clear();game.update(1/60);
    }
    assert.equal(game.snapshot.phase,"over");assert.equal(game.snapshot.reason,"time");assert.equal(game.snapshot.seconds,0);
    game.start();assert.equal(game.snapshot.phase,"running");assert.equal(game.snapshot.seconds,45);
    assert.equal(game.snapshot.score,0);assert.equal(game.snapshot.mistakes,0);assert.equal(game.targets.size,0);
    assert.deepEqual(game.drainEvents(),[]);game.dispose();
});

test("best score survives rounds, never decreases, and tolerates blocked/invalid storage", () => {
    const old=globalThis.localStorage,storage=new Map();
    try {
        globalThis.localStorage={getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value)};
        assert.equal(readNinjaBest(),0);assert.equal(saveNinjaBest(45),45);assert.equal(saveNinjaBest(10),45);
        assert.equal(readNinjaBest(),45);assert.equal(saveNinjaBest(NaN),45);
        storage.set("lauaviin:ninja:best","broken");assert.equal(readNinjaBest(),0);
        globalThis.localStorage={getItem(){throw Error("Blocked")},setItem(){throw Error("Blocked")}};
        assert.equal(readNinjaBest(),0);assert.equal(saveNinjaBest(20),20);
    }finally{if(old===undefined)delete globalThis.localStorage;else globalThis.localStorage=old;}
});
