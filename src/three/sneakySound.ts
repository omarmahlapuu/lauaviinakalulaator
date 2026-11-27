import type { SneakyCue } from "../game/sneakyRound";

export function createSneakySound() {
    let context: AudioContext | undefined, muted = false;
    const active = new Set<OscillatorNode>();
    const tone = (frequency: number, delay: number, duration: number, volume: number, type: OscillatorType = "sine") => {
        if (!context || context.state !== "running" || muted) return;
        const oscillator = context.createOscillator(), gain = context.createGain(), at = context.currentTime + delay;
        oscillator.type = type; oscillator.frequency.setValueAtTime(frequency, at); oscillator.frequency.exponentialRampToValueAtTime(frequency * 0.62, at + duration);
        gain.gain.setValueAtTime(0, at); gain.gain.linearRampToValueAtTime(volume, at + 0.009); gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
        oscillator.connect(gain); gain.connect(context.destination); active.add(oscillator);
        oscillator.onended = () => { active.delete(oscillator); oscillator.disconnect(); gain.disconnect(); };
        oscillator.start(at); oscillator.stop(at + duration + 0.01);
    };
    return {
        arm() { try { context ??= new AudioContext(); void context.resume().catch(() => {}); } catch { /* Visual cues remain available without audio. */ } },
        cue(cue: SneakyCue) {
            if (cue === "steps") { tone(95, 0, 0.12, 0.11); tone(80, 0.24, 0.13, 0.1); }
            else if (cue === "door") { tone(730, 0, 0.09, 0.025, "triangle"); tone(390, 0.13, 0.16, 0.03, "triangle"); }
            else tone(270, 0, 0.16, 0.025, "triangle");
        },
        sip() { tone(340, 0, 0.09, 0.025); tone(470, 0.08, 0.08, 0.015); },
        caught() { tone(125, 0, 0.35, 0.06, "triangle"); tone(87, 0.12, 0.5, 0.05, "triangle"); },
        impact(index: number) { tone(index ? 84 : 105, 0, 0.12, 0.075, "triangle"); tone(420, 0, 0.055, 0.035, "sawtooth"); },
        mute(value: boolean) { muted = value; if (value) active.forEach(node => { try { node.stop(); } catch { /* Already stopped. */ } }); },
        dispose() { active.forEach(node => { try { node.stop(); } catch { /* Already stopped. */ } }); active.clear(); if (context) void context.close().catch(() => {}); },
    };
}
