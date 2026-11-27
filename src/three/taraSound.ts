export function createTaraSound() {
    let context: AudioContext | undefined, muted = false;
    const active = new Set<OscillatorNode>();
    const tone = (frequency: number, delay: number, duration: number, volume: number, type: OscillatorType = "sine") => {
        if (!context || context.state !== "running" || muted) return;
        const node = context.createOscillator(), gain = context.createGain(), at = context.currentTime + delay;
        node.type = type; node.frequency.setValueAtTime(frequency, at); node.frequency.exponentialRampToValueAtTime(frequency * 0.7, at + duration);
        gain.gain.setValueAtTime(0, at); gain.gain.linearRampToValueAtTime(volume, at + 0.008); gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
        node.connect(gain); gain.connect(context.destination); active.add(node);
        node.onended = () => { active.delete(node); node.disconnect(); gain.disconnect(); }; node.start(at); node.stop(at + duration + 0.01);
    };
    return {
        arm() { try { context ??= new AudioContext(); void context.resume().catch(() => {}); } catch { /* Gameplay does not require audio. */ } },
        bank() { tone(700, 0, 0.09, 0.03, "triangle"); },
        score() { tone(760, 0, 0.14, 0.035); tone(1150, 0.09, 0.19, 0.025); },
        saved() { tone(530, 0, 0.1, 0.025); tone(800, 0.07, 0.13, 0.02); },
        miss() { tone(105, 0, 0.22, 0.04, "triangle"); },
        mute(value: boolean) { muted = value; if (value) active.forEach(node => { try { node.stop(); } catch { /* Already ended. */ } }); },
        dispose() { active.forEach(node => { try { node.stop(); } catch { /* Already ended. */ } }); active.clear(); if (context) void context.close().catch(() => {}); },
    };
}
