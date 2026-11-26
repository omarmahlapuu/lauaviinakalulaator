export const createGlassBreakSound = (volume = 0.16) => {
    let context: AudioContext | null = null;
    return {
        arm() {
            try {
                context ??= new AudioContext();
                void context.resume().catch(() => {});
            } catch { /* Audio is optional when the browser does not support it. */ }
        },
        play() {
            if (!context || context.state !== "running") return;
            const now = context.currentTime;
            const output = context.createGain();
            output.gain.value = Math.max(0, Math.min(1, volume));
            output.connect(context.destination);
            const buffer = context.createBuffer(1, context.sampleRate * 0.65, context.sampleRate);
            const data = buffer.getChannelData(0);
            for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (context.sampleRate * 0.11));
            const noise = context.createBufferSource();
            const filter = context.createBiquadFilter();
            filter.type = "highpass"; filter.frequency.value = 2200;
            noise.buffer = buffer; noise.connect(filter); filter.connect(output);
            noise.start(now);
            for (let i = 0; i < 12; i++) {
                const oscillator = context.createOscillator();
                const gain = context.createGain();
                const start = now + i * 0.013;
                oscillator.type = "sine";
                oscillator.frequency.value = 1700 + Math.random() * 7000;
                gain.gain.setValueAtTime(0.18, start);
                gain.gain.exponentialRampToValueAtTime(0.001, start + 0.12 + i * 0.018);
                oscillator.connect(gain); gain.connect(output);
                oscillator.start(start); oscillator.stop(start + 0.4);
            }
            noise.onended = () => { output.disconnect(); filter.disconnect(); };
        },
        dispose() { if (context) void context.close().catch(() => {}); context = null; },
    };
};
