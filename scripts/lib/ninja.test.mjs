import assert from "node:assert/strict";
import { test } from "node:test";
import Matter from "matter-js";

import { NinjaRound, initialNinjaSnapshot, targetSize } from "../../src/game/ninjaRound.ts";
import { ninjaDifficulty, ninjaPreviousWaves, ninjaMaxLaunched, NINJA_BREAK_SECONDS } from "../../src/game/ninjaLevels.ts";
import { readNinjaBest, saveNinjaBest } from "../../src/game/ninjaScores.ts";
const round = () => { const game = new NinjaRound(800,600,() => 0.5); game.start(); return game; };
const target = (game,kind,x,y=250) => {
    const item = game.launch(kind,x); Matter.Body.setPosition(item.body,{x,y}); Matter.Body.setAngle(item.body,0); return item;
};
function play(game, seconds, observe=()=>{}) {
    for(let i=0;i<Math.ceil(seconds*60);i++) {
        game.update(1/60);
        for(const item of [...game.targets.values()]) if(item.kind!=="vodka"&&item.body.position.y<game.height-item.size/2) game.slice(item.body.position,item.body.position,Math.round(game.elapsed*60)+item.id);
        observe(game.snapshot);
    }
}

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

test("endless levels continue past 45 seconds, keep scores and reset completely on restart", () => {
    const game = round();
    const levels=new Set(),breaks=new Set();let previousScore=0;
    play(game,180,state=>{
        levels.add(state.level);if(state.stage==="break"){breaks.add(state.level);assert.equal(game.targets.size,0);assert(state.breakSeconds>=1&&state.breakSeconds<=NINJA_BREAK_SECONDS);}
        assert(state.score>=previousScore);previousScore=state.score;
        assert(game.targets.size<=24);assert.equal(Matter.Composite.allBodies(game.physics.world).length,game.targets.size);
    });
    assert.equal(game.snapshot.phase,"running");assert.equal(game.snapshot.reason,null);assert.equal(game.snapshot.mistakes,0);
    assert(levels.size>=10);assert(breaks.size>=9);assert(game.snapshot.cut>100);
    game.start();assert.deepEqual(game.snapshot,{...initialNinjaSnapshot(),phase:"running"});assert.equal(game.targets.size,0);
    assert.deepEqual(game.drainEvents(),[]);game.dispose();
});

test("waves begin gently, keep hazards to one, and fit both desktop and phone widths", () => {
  for(const width of [296,800,1512]) {
    const game = new NinjaRound(width,600,() => 0); game.start();
    const waves = [];
    const launch = game.launch.bind(game);
    game.launch = (kind,x) => {
        let wave = waves.at(-1);
        if (!wave || wave.time !== game.elapsed) {
            wave = { time:game.elapsed,level:game.snapshot.level, kinds:[],positions:[] }; waves.push(wave);
        }
        wave.kinds.push(kind);wave.positions.push(x);
        return launch(kind,x);
    };
    play(game,130);
    assert(waves.some(wave=>wave.level>=8));
    for(let i=0;i<waves.length;i++) {
        const wave = waves[i];
        assert(wave.kinds.length>=2&&wave.kinds.length<=4);
        if(wave.level<4)assert.equal(wave.kinds.length,2);
        assert(wave.kinds.filter(kind=>kind==="vodka").length<=1);
        assert(wave.kinds.some(kind=>kind!=="vodka"));
        if(wave.level===1)assert(!wave.kinds.includes("vodka"));
        else assert(wave.kinds.includes("vodka"));
        if(wave.level===2||wave.level===3)assert([0,wave.kinds.length-1].includes(wave.kinds.indexOf("vodka")));
        for(let j=0;j<wave.positions.length;j++) {
            assert(wave.positions[j]>=targetSize(width)*0.7-1e-8&&wave.positions[j]<=width-targetSize(width)*0.7+1e-8);
            if(j)assert(wave.positions[j]-wave.positions[j-1]>=92);
        }
        if(i>0&&waves[i-1].level===wave.level) {
            const previous=waves[i-1];
            const expected=ninjaDifficulty(wave.level).interval;
            assert(wave.time-previous.time>=expected-1e-8);
            assert(wave.time-previous.time<expected+1/60+1e-8);
        }
    }
    game.start();
    for(let i=0;i<40;i++)game.update(1/60);
    assert([...game.targets.values()].every(item=>item.kind!=="vodka"));
    game.dispose();
  }
});
test("inter-level breaks wait for the last target, freeze on pause and keep all three lives", () => {
    const game=round();
    for(let step=0;step<5000&&game.snapshot.stage!=="break";step++)play(game,1/60);
    assert.equal(game.snapshot.stage,"break");const state=game.snapshot,elapsed=game.elapsed;
    assert.equal(state.wave,state.waves);assert.equal(game.targets.size,0);
    game.pause();for(let i=0;i<300;i++)game.update(1/60);
    assert.equal(game.elapsed,elapsed);assert.deepEqual(game.snapshot,{...state,phase:"paused"});
    game.resume();play(game,NINJA_BREAK_SECONDS+.1);assert.equal(game.snapshot.level,2);assert.equal(game.snapshot.wave,0);assert.equal(game.snapshot.mistakes,0);assert.equal(game.snapshot.score,state.score);
    game.dispose();
});
test("difficulty and previous-wave arithmetic remain bounded through very late levels", () => {
    let total=0,launched=0;
    for(let level=1;level<=1000;level++) {
        assert.equal(ninjaPreviousWaves(level),total);const d=ninjaDifficulty(level);total+=d.waves;
        assert.equal(ninjaMaxLaunched(level,0),launched);launched+=d.count*d.waves;
        assert(d.waves>=4&&d.waves<=8);assert(d.interval>=.95&&d.interval<=1.85);assert(d.danger>=0&&d.danger<=.36);assert(d.gravity>=.0013&&d.gravity<=.0013*1.22);
    }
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
