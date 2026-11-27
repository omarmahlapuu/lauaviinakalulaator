export type TaraAim = { angle: number; power: number };
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export function boundedTaraAim(angle: number, power: number): TaraAim {
    return { angle: Math.round(clamp(Number.isFinite(angle) ? angle : 0, -65, 65)) || 0, power: Math.round(clamp(Number.isFinite(power) ? power : 42, 10, 100)) };
}

export function taraAimFromStick(x: number, y: number): TaraAim {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return { angle: 0, power: 42 };
    const length = Math.hypot(x, y);
    if (!length) return { angle: 0, power: 55 };
    // Map the round travel area onto both full slider ranges, including corners.
    const scale = Math.min(1, length) / Math.max(Math.abs(x), Math.abs(y));
    return boundedTaraAim(-x * scale * 65, 55 + y * scale * 45);
}

export function taraStickFromAim(aim: TaraAim) {
    const bounded = boundedTaraAim(aim.angle, aim.power), x = -bounded.angle / 65, y = (bounded.power - 55) / 45;
    const length = Math.hypot(x, y), scale = length ? Math.max(Math.abs(x), Math.abs(y)) / length : 0;
    return { x: x * scale, y: y * scale };
}
