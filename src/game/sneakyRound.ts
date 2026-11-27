export type SneakyPhase = "ready" | "running" | "paused" | "caught" | "over";
export type SneakyGaze = "away" | "warning" | "watching";
export type SneakyCue = "head" | "steps" | "door";
export type SneakySnapshot = {
    phase: SneakyPhase; gaze: SneakyGaze; cue: SneakyCue; seconds: number;
    score: number; progress: number; tilt: number; holding: boolean; dodges: number; tension: number;
};
export const SNEAKY_SECONDS = 45;
const initial = (): SneakySnapshot => ({ phase: "ready", gaze: "away", cue: "head", seconds: SNEAKY_SECONDS, score: 0, progress: 0, tilt: 0, holding: false, dodges: 0, tension: 0 });

/** A small time-based state machine. Rendering, input and audio never decide the outcome. */
export class SneakyRound {
    private state = initial();
    elapsed = 0;
    private until = 3;
    private warningDuration = 1.2;
    private fake = false;
    private glance = 0;
    constructor(private random: () => number = Math.random) {}
    get snapshot(): SneakySnapshot { return { ...this.state }; }
    start() { this.state = { ...initial(), phase: "running" }; this.elapsed = 0; this.until = 3; this.glance = 0; this.fake = false; }
    hold(value: boolean) { this.state.holding = this.state.phase === "running" && value; }
    pause() { if (this.state.phase === "running") { this.state.phase = "paused"; this.state.holding = false; } }
    resume() { if (this.state.phase === "paused") { this.state.phase = "running"; this.state.holding = false; } }
    private nextGlance() {
        this.state.gaze = "away"; this.state.tension = 0;
        this.until = this.elapsed + Math.max(1.35, 2.8 - this.elapsed * 0.025) + this.random() * 1.7;
    }
    update(delta: number) {
        if (this.state.phase !== "running" || !Number.isFinite(delta) || delta <= 0) return;
        // Bounded fixed-size substeps keep release/catch ordering consistent at low frame rates.
        let remaining = Math.min(delta, 0.1);
        while (remaining > 0.000001 && this.state.phase === "running") {
            const dt = Math.min(remaining, 1 / 120); remaining -= dt; this.elapsed += dt;
            this.state.seconds = Math.max(0, Math.ceil(SNEAKY_SECONDS - this.elapsed - 1e-8));
            this.state.tilt = Math.max(0, Math.min(1, this.state.tilt + (this.state.holding ? 3.4 : -5.5) * dt));
            if (this.elapsed + 1e-8 >= this.until) {
                if (this.state.gaze === "away") {
                    this.state.gaze = "warning";
                    this.state.cue = this.glance === 0 ? "head" : (["head", "steps", "door"] as const)[Math.min(2, Math.floor(this.random() * 3))];
                    this.warningDuration = Math.max(0.72, 1.2 - this.elapsed * 0.009);
                    this.fake = this.glance > 0 && this.random() < 0.28;
                    this.glance++; this.until = this.elapsed + this.warningDuration;
                } else if (this.state.gaze === "warning") {
                    if (this.fake) this.nextGlance();
                    else { this.state.gaze = "watching"; this.until = this.elapsed + 0.9 + this.random() * 1.1; }
                } else { this.state.dodges++; this.nextGlance(); }
            }
            this.state.tension = this.state.gaze === "warning" ? Math.min(1, 1 - (this.until - this.elapsed) / this.warningDuration) : this.state.gaze === "watching" ? 1 : 0;
            if (this.state.gaze === "watching" && this.state.tilt > 0.16) {
                this.state.phase = "caught"; this.state.holding = false; break;
            }
            if (this.state.tilt > 0.82 && this.state.holding) {
                this.state.progress += dt / 1.05;
                if (this.state.progress >= 1) { this.state.score++; this.state.progress -= 1; }
            }
            if (this.elapsed + 1e-8 >= SNEAKY_SECONDS) { this.state.phase = "over"; this.state.holding = false; }
        }
    }
}
