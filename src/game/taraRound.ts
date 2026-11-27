import { Body, Box, ContactMaterial, Cylinder, Material, Plane, Vec3, World } from "cannon-es";
import { TARA_ORIGIN, TARA_BIN, TARA_SAFE, TARA_TOTAL, TARA_VODKA_SLOTS, TARA_LEVEL_TARGET, taraDifficulty, type TaraKind } from "./taraCatalog";
export { TARA_ORIGIN, TARA_BIN, TARA_SAFE, type TaraKind } from "./taraCatalog";

export type TaraPhase = "ready" | "running" | "paused" | "over";
export type TaraSnapshot = {
    phase: TaraPhase; mode: "aim" | "flight" | "placing" | "result"; score: number; mistakes: number;
    recycled: number; saved: number; completed: number; level: number; banks: number; distance: number;
    current: TaraKind; upcoming: TaraKind[]; reason: "mistakes" | null;
};
export type TaraEvent = { id: number; type: "bank" | "score" | "miss" | "saved" | "danger" | "level"; points: number; banks: number; kind: TaraKind; level?: number };
export function initialTaraSnapshot(): TaraSnapshot {
    return { phase: "ready", mode: "aim", score: 0, mistakes: 0, recycled: 0, saved: 0, completed: 0, level: 1, banks: 0, distance: 5.5, current: "limpa", upcoming: ["limpa", "arctic", "vodka"], reason: null };
}
export function safeTaraDrop(x: number, z: number, speed: number) {
    return Number.isFinite(x) && Number.isFinite(z) && Number.isFinite(speed) && speed >= 0 && speed <= 1.3 && Math.abs(x - TARA_SAFE.x) < 0.65 && Math.abs(z - TARA_SAFE.z) < 0.65;
}
export function taraVelocity(angle: number, power: number) {
    const boundedPower = Math.max(0, Math.min(1, power)), radians = Math.max(-65, Math.min(65, angle)) * Math.PI / 180;
    const speed = 3 + boundedPower * 5.3;
    return new Vec3(Math.sin(radians) * speed, 4.2 + boundedPower * 3.4, -Math.cos(radians) * speed);
}

export class TaraRound {
    readonly world = new World({ gravity: new Vec3(0, -9.82, 0), allowSleep: true });
    readonly bin = new Body({ mass: 0, type: Body.KINEMATIC, allowSleep: false });
    body: Body | null = null;
    private bottleMaterial = new Material("bottle");
    private walls = new Set<number>();
    private queue: TaraKind[] = [];
    private state: TaraSnapshot = initialTaraSnapshot();
    private binPhase = 0;
    private binAmplitude = 0;
    private binSpeed = 0;
    private accumulator = 0;
    private elapsed = 0;
    private shotStarted = 0;
    private resultUntil = 0;
    private lastBank = -10;
    private enteredMouth = false;
    private bankKick: Vec3 | null = null;
    private events: TaraEvent[] = [];
    private eventId = 0;
    private predictor: TaraRound | null = null;
    private resultInBin = false;
    constructor(private random = Math.random) {
        const floorMaterial = new Material("floor"), wallMaterial = new Material("wall"), binMaterial = new Material("bin");
        this.world.defaultContactMaterial.friction = 0.3;
        this.world.addContactMaterial(new ContactMaterial(this.bottleMaterial, floorMaterial, { restitution: 0.12, friction: 0.6 }));
        this.world.addContactMaterial(new ContactMaterial(this.bottleMaterial, wallMaterial, { restitution: 0.88, friction: 0.015 }));
        this.world.addContactMaterial(new ContactMaterial(this.bottleMaterial, binMaterial, { restitution: 0.12, friction: 0.4 }));
        const floor = new Body({ mass: 0, material: floorMaterial, shape: new Plane() });
        floor.quaternion.setFromEuler(-Math.PI / 2, 0, 0); this.world.addBody(floor);
        for (const x of [-3.1, 3.1]) {
            const wall = new Body({ mass: 0, material: wallMaterial, shape: new Box(new Vec3(0.1, 2.5, 8)), position: new Vec3(x, 2.5, -1) });
            this.world.addBody(wall); this.walls.add(wall.id);
        }
        const back = new Body({ mass: 0, material: floorMaterial, shape: new Box(new Vec3(3.2, 0.225, 0.1)), position: new Vec3(0, 0.225, -7.5) }); this.world.addBody(back);
        this.bin.material = binMaterial;
        for (let i = 0; i < 24; i++) {
            const angle = i / 24 * Math.PI * 2;
            this.bin.addShape(new Box(new Vec3(0.035, TARA_BIN.height / 2, 0.086)), new Vec3(Math.cos(angle) * TARA_BIN.radius, TARA_BIN.height / 2, Math.sin(angle) * TARA_BIN.radius));
            this.bin.shapeOrientations[i].setFromEuler(0, -angle, 0);
        }
        this.bin.addShape(new Cylinder(0.61, 0.61, 0.08, 24), new Vec3(0, 0.04, 0));
        this.bin.position.z = TARA_BIN.startZ; this.world.addBody(this.bin);
    }
    get snapshot(): TaraSnapshot { return { ...this.state, upcoming: [...this.state.upcoming] }; }
    get durationMs() { return Math.round(this.elapsed * 1000); }
    preview(angle: number, power: number) {
        const prediction = this.predictor ??= new TaraRound(() => 0.5);
        prediction.start();
        prediction.state.current = this.state.current; prediction.state.level = this.state.level;
        prediction.state.recycled = this.state.recycled;
        prediction.binPhase = this.binPhase; prediction.binAmplitude = this.binAmplitude; prediction.binSpeed = this.binSpeed;
        prediction.bin.position.copy(this.bin.position); prediction.bin.aabbNeedsUpdate = true;
        const points = [{ ...TARA_ORIGIN, bounced: false }];
        if (!prediction.flick(angle, power)) return points;
        let end = 0.72, bounced = false;
        // Same colliders, bottle shape, tumble and spring impulse as the real throw.
        for (let step = 1; step <= Math.ceil(end * 120); step++) {
            prediction.update(1 / 120);
            const bank = prediction.drainEvents().some(event => event.type === "bank");
            if (bank && !bounced) { bounced = true; end = Math.min(0.94, step / 120 + 0.2); }
            if (step % 3 === 0 || bank) points.push({ ...prediction.body!.position, bounced });
            if (prediction.state.mode !== "flight") break;
        }
        return points;
    }
    start() {
        if (this.body) this.world.removeBody(this.body); this.body = null;
        this.queue = Array.from({ length: 4 }, (_, index) => this.kindAt(index));
        this.state = { ...initialTaraSnapshot(), phase: "running", current: this.queue[0], upcoming: this.queue.slice(1) };
        this.elapsed = 0; this.accumulator = 0; this.events = []; this.eventId = 0; this.lastBank = -10;
        this.binPhase = 0; this.binAmplitude = 0; this.binSpeed = 0;
        this.resultInBin = false;
        this.bin.position.set(0, 0, TARA_BIN.startZ); this.bin.velocity.setZero(); this.bin.aabbNeedsUpdate = true;
    }
    private kindAt(index: number): TaraKind {
        if (index === 0) return "limpa";
        return TARA_VODKA_SLOTS.some(slot => slot === index % TARA_TOTAL) ? "vodka" : (["limpa", "arctic", "mahl"] as const)[Math.min(2, Math.floor(this.random() * 3))];
    }
    private moveBin(dt: number) {
        const difficulty = taraDifficulty(this.state.level, this.state.recycled), ease = 1 - Math.exp(-3 * dt);
        this.binAmplitude += (difficulty.amplitude - this.binAmplitude) * ease;
        this.binSpeed += (difficulty.speed - this.binSpeed) * ease;
        this.binPhase = (this.binPhase + this.binSpeed * dt) % (Math.PI * 2);
        const targetX = 2.1 * Math.tanh((difficulty.lane + this.binAmplitude * Math.sin(this.binPhase)) / 2.1);
        const x = this.bin.position.x + (targetX - this.bin.position.x) * ease;
        const z = this.bin.position.z + (difficulty.z - this.bin.position.z) * ease;
        this.bin.velocity.set((x - this.bin.position.x) / dt, 0, (z - this.bin.position.z) / dt);
        this.bin.aabbNeedsUpdate = true;
    }
    pause() { if (this.state.phase === "running") this.state.phase = "paused"; }
    resume() { if (this.state.phase === "paused") this.state.phase = "running"; }
    flick(angle: number, power: number) {
        if (this.state.phase !== "running" || this.state.mode !== "aim" || !Number.isFinite(angle) || !Number.isFinite(power)) return false;
        const shape = this.state.current === "mahl" ? new Box(new Vec3(0.16, 0.35, 0.13)) : new Cylinder(0.14, 0.16, 0.78, 12);
        this.body = new Body({ mass: 0.22, material: this.bottleMaterial, shape, position: new Vec3(TARA_ORIGIN.x, TARA_ORIGIN.y, TARA_ORIGIN.z), linearDamping: 0.015, angularDamping: 0.12 });
        this.body.velocity.copy(taraVelocity(angle, power)); this.body.angularVelocity.set(-1.1, 0.4, angle * -0.012);
        this.body.addEventListener("collide", (event: { body: Body }) => {
            if (this.state.mode !== "flight" || !this.walls.has(event.body.id) || this.elapsed - this.lastBank < 0.15) return;
            this.lastBank = this.elapsed; this.state.banks++; this.push("bank", 0);
            this.bankKick = new Vec3(-Math.sign(event.body.position.x) * Math.abs(this.body!.velocity.x) * 0.94, 0, this.body!.velocity.z);
        });
        this.world.addBody(this.body); this.state.mode = "flight"; this.state.banks = 0;
        this.enteredMouth = false; this.bankKick = null; this.shotStarted = this.elapsed; this.lastBank = -10;
        return true;
    }
    placeAside() {
        if (this.state.phase !== "running" || this.state.mode !== "aim") return false;
        this.state.banks = 0;
        if (this.state.current !== "vodka") { this.finish("danger", 0); return false; }
        this.state.mode = "placing"; this.shotStarted = this.elapsed; return true;
    }
    private push(type: TaraEvent["type"], points: number) { this.events.push({ id: ++this.eventId, type, points, banks: this.state.banks, kind: this.state.current, ...(type === "level" ? { level: this.state.level } : {}) }); }
    private finish(type: Exclude<TaraEvent["type"], "bank" | "level">, points: number) {
        if (type === "score") this.state.recycled++;
        else if (type === "saved") this.state.saved++;
        else this.state.mistakes++;
        this.state.score += points; this.state.completed++; this.state.mode = "result"; this.resultUntil = this.elapsed + 0.72;
        this.resultInBin = type === "score";
        this.push(type, points);
        if (this.body) { this.body.collisionFilterMask = 0; this.body.velocity.setZero(); this.body.angularVelocity.setZero(); this.body.sleep(); }
        if (this.state.mistakes >= 3) { this.state.phase = "over"; this.state.reason = "mistakes"; }
    }
    private next() {
        if (this.body) this.world.removeBody(this.body); this.body = null;
        this.queue.shift(); this.queue.push(this.kindAt(this.state.completed + 3));
        this.state.current = this.queue[0]; this.state.upcoming = this.queue.slice(1);
        this.state.mode = "aim"; this.state.banks = 0;
        const level = 1 + Math.floor(this.state.recycled / TARA_LEVEL_TARGET);
        if (level !== this.state.level) { this.state.level = level; this.push("level", 0); }
    }
    update(delta: number) {
        if (this.state.phase !== "running" || !Number.isFinite(delta) || delta <= 0) return;
        this.accumulator += Math.min(delta, 0.1);
        const dt = 1 / 120;
        while (this.accumulator + 1e-9 >= dt && this.state.phase === "running") {
            this.accumulator -= dt; this.elapsed += dt;
            const previousY = this.body?.position.y ?? 0;
            this.moveBin(dt); this.world.step(dt);
            if (this.state.mode === "result" && this.resultInBin && this.body) {
                this.body.position.x = this.bin.position.x; this.body.position.z = this.bin.position.z;
            }
            this.state.distance = TARA_ORIGIN.z - this.bin.position.z;
            if (this.state.mode === "placing") { if (this.elapsed - this.shotStarted >= 0.5) this.finish("saved", 15); continue; }
            if (this.state.mode === "result") { if (this.elapsed >= this.resultUntil) this.next(); continue; }
            if (this.state.mode !== "flight" || !this.body) continue;
            if (this.bankKick) {
                // Spring bumpers return translational energy lost to the bottle's tumble.
                this.body.applyImpulse(new Vec3(this.bankKick.x - this.body.velocity.x, 0, this.bankKick.z - this.body.velocity.z).scale(this.body.mass));
                this.bankKick = null;
            }
            const point = this.body.position, age = this.elapsed - this.shotStarted;
            const inside = Math.hypot(point.x - this.bin.position.x, point.z - this.bin.position.z) < TARA_BIN.radius - 0.13;
            if (previousY >= TARA_BIN.height && point.y < TARA_BIN.height && inside && this.body.velocity.y < 0) this.enteredMouth = true;
            if (this.state.current === "vodka") { if (age > 0.9) this.finish("danger", 0); }
            else if (this.enteredMouth && inside && point.y < TARA_BIN.height - 0.13) this.finish("score", 10 * (1 + Math.min(3, this.state.banks)));
            else if (age > 3.6 || (age > 1.25 && point.y < 0.46 && Math.abs(this.body.velocity.y) < 1.5)) this.finish("miss", 0);
        }
    }
    get placingProgress() { return this.state.mode === "placing" ? Math.min(1, (this.elapsed - this.shotStarted) / 0.5) : this.state.mode === "result" && this.state.current === "vodka" ? 1 : 0; }
    drainEvents() { const events = this.events; this.events = []; return events; }
    dispose() { this.predictor?.dispose(); this.predictor = null; for (const body of [...this.world.bodies]) this.world.removeBody(body); this.body = null; this.events = []; }
}
