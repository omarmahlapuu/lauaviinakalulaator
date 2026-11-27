import Matter from "matter-js";

export type NinjaKind = "limpa" | "arctic" | "mahl" | "vodka";
export type NinjaPhase = "ready" | "running" | "paused" | "over";
export type NinjaSnapshot = { phase:NinjaPhase; score:number; mistakes:number; seconds:number; combo:number; bestCombo:number; reason:"time" | "mistakes" | null };
export type NinjaTarget = { id:number; kind:NinjaKind; body:Matter.Body; size:number };
export type NinjaEvent = { type:"slice" | "danger" | "miss"; target:NinjaTarget; points:number; combo:number; direction:Matter.Vector };
const STEP = 1000 / 60;
export const ROUND_SECONDS = 45;
export const targetSize = (width:number) => Math.min(150, Math.max(92, width * 0.105));

export class NinjaRound {
    readonly physics = Matter.Engine.create({ gravity:{ x:0, y:1, scale:0.0013 } });
    readonly targets = new Map<number, NinjaTarget>();
    elapsed = 0;
    private state:NinjaSnapshot = { phase:"ready", score:0, mistakes:0, seconds:ROUND_SECONDS, combo:0, bestCombo:0, reason:null };
    private accumulator = 0;
    private nextWave = 0.5;
    private lastStroke = -1;
    private lastHit = -Infinity;
    private events:NinjaEvent[] = [];
    constructor(public width:number, public height:number, private random = Math.random) {}
    get snapshot() { return { ...this.state }; }
    start() {
        Matter.Composite.clear(this.physics.world, false);
        Matter.Engine.clear(this.physics);
        this.targets.clear(); this.events = []; this.elapsed = 0; this.accumulator = 0;
        this.nextWave = 0.5; this.lastStroke = -1; this.lastHit = -Infinity;
        this.state = { phase:"running", score:0, mistakes:0, seconds:ROUND_SECONDS, combo:0, bestCombo:0, reason:null };
    }
    pause() { if (this.state.phase === "running") this.state.phase = "paused"; }
    resume() { if (this.state.phase === "paused") this.state.phase = "running"; }
    resize(width:number, height:number) {
        const sx = width / this.width, sy = height / this.height;
        for (const target of this.targets.values()) {
            Matter.Body.setPosition(target.body, { x:target.body.position.x * sx, y:target.body.position.y * sy });
            Matter.Body.setVelocity(target.body, { x:target.body.velocity.x * sx, y:target.body.velocity.y * sy });
            const size = targetSize(width);
            Matter.Body.scale(target.body, size / target.size, size / target.size); target.size = size;
        }
        this.width = width; this.height = height;
    }
    launch(kind:NinjaKind, x = this.width / 2) {
        const size = targetSize(this.width);
        const body = Matter.Bodies.rectangle(x, this.height + size, size * 0.42, size * 0.88, {
            frictionAir:0, collisionFilter:{ mask:0 }, angle:(this.random() - 0.5) * 0.5,
        });
        const acceleration = this.physics.gravity.scale * STEP * STEP;
        const vy = -Math.sqrt(2 * acceleration * (this.height * (0.6 + this.random() * 0.14) + size));
        const destination = Math.max(size / 2 + 18, Math.min(this.width - size / 2 - 18, x + (this.random() - 0.5) * this.width * 0.22));
        Matter.Body.setVelocity(body, { x:(destination - x) / (-vy / acceleration), y:vy });
        Matter.Body.setAngularVelocity(body, (this.random() - 0.5) * 0.065);
        const target = { id:body.id, kind, body, size };
        this.targets.set(body.id, target); Matter.Composite.add(this.physics.world, body);
        return target;
    }
    private mistake() {
        this.state.mistakes++; this.state.combo = 0; this.lastHit = -Infinity;
        if (this.state.mistakes === 3) { this.state.phase = "over"; this.state.reason = "mistakes"; }
    }
    private remove(target:NinjaTarget) {
        this.targets.delete(target.id); Matter.Composite.remove(this.physics.world, target.body);
    }
    slice(from:Matter.Vector, to:Matter.Vector, stroke:number) {
        if (this.state.phase !== "running") return;
        const bodies = Array.from(this.targets.values(), target => target.body);
        const distance = Matter.Vector.magnitude(Matter.Vector.sub(to, from));
        const hits = distance < 1 ? Matter.Query.point(bodies, to) : Matter.Query.ray(bodies, from, to, 10).map(hit => hit.bodyA);
        const direction = distance < 1 ? { x:1, y:0 } : Matter.Vector.normalise(Matter.Vector.sub(to, from));
        const ordered = [...new Set(hits)].sort((a,b) => Matter.Vector.dot(Matter.Vector.sub(a.position, from), direction) - Matter.Vector.dot(Matter.Vector.sub(b.position, from), direction));
        for (const body of ordered) {
            if (this.state.phase !== "running") break;
            const target = this.targets.get(body.id);
            if (!target) continue;
            this.remove(target);
            if (target.kind === "vodka") {
                this.mistake(); this.events.push({ type:"danger", target, points:0, combo:0, direction });
            } else {
                const combo = stroke === this.lastStroke && this.elapsed - this.lastHit <= 0.4 ? this.state.combo + 1 : 1;
                const points = 10 + Math.min(4, combo - 1) * 5;
                this.state.combo = combo; this.state.bestCombo = Math.max(combo, this.state.bestCombo);
                this.state.score += points; this.lastHit = this.elapsed; this.lastStroke = stroke;
                this.events.push({ type:"slice", target, points, combo, direction });
            }
        }
    }
    update(delta:number) {
        if (this.state.phase !== "running" || !Number.isFinite(delta) || delta <= 0) return;
        this.accumulator += Math.min(delta, 0.1) * 1000;
        while (this.accumulator >= STEP && this.state.phase === "running") {
            this.accumulator -= STEP; this.elapsed += STEP / 1000;
            this.state.seconds = Math.max(0, Math.ceil(ROUND_SECONDS - this.elapsed));
            if (this.elapsed >= ROUND_SECONDS) { this.state.phase = "over"; this.state.reason = "time"; break; }
            if (this.elapsed >= this.nextWave) {
                const count = this.elapsed < 30 ? 2 : 3;
                const progress = Math.min(1, this.elapsed / ROUND_SECONDS);
                const size = targetSize(this.width);
                const center = this.width * (0.38 + this.random() * 0.24);
                let hasDanger = false;
                for (let i=0;i<count;i++) {
                    // Leave a safe target in every wave, with time to learn before hazards appear.
                    const danger: boolean = !hasDanger && this.elapsed >= 7 && this.random() < 0.10 + progress * 0.12;
                    hasDanger ||= danger;
                    const kinds:NinjaKind[] = ["limpa", "arctic", "mahl"];
                    const kind = danger ? "vodka" : kinds[Math.min(2, Math.floor(this.random() * 3))];
                    const x = Math.max(size * 0.7, Math.min(this.width - size * 0.7, center + (i - (count - 1) / 2) * size));
                    this.launch(kind, x);
                }
                this.nextWave = this.elapsed + 1.65 - progress * 0.7;
            }
            Matter.Engine.update(this.physics, STEP);
            for (const target of this.targets.values()) {
                if (target.body.position.y <= this.height + target.size * 1.7 || target.body.velocity.y <= 0) continue;
                this.remove(target);
                if (target.kind !== "vodka") {
                    this.mistake(); this.events.push({ type:"miss", target, points:0, combo:0, direction:{ x:0, y:1 } });
                    if (this.state.mistakes >= 3) break;
                }
            }
        }
    }
    drainEvents() { const events = this.events; this.events = []; return events; }
    dispose() { this.targets.clear(); this.events = []; Matter.Composite.clear(this.physics.world, false); Matter.Engine.clear(this.physics); }
}
