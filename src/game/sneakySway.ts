/** Small, bounded first-person motion; never a measure of real intoxication. */
export function sneakySway(shots: number, time: number, lastShotAt = -Infinity, reducedMotion = false) {
    const zero = { x: 0, y: 0, yaw: 0, roll: 0 };
    if (reducedMotion || !Number.isFinite(shots) || shots <= 0 || !Number.isFinite(time) || time < 0) return zero;
    const strength = 0.12 + 0.88 * shots / (shots + 18);
    const age = time - lastShotAt;
    const kick = Number.isFinite(age) && age >= 0 && age < 0.75 ? Math.sin(age / 0.75 * Math.PI) * Math.exp(-age * 2.5) : 0;
    const side = Math.floor(shots) % 2 ? -1 : 1;
    return {
        x: (Math.sin(time * 1.7) * 0.035 + side * kick * 0.012) * strength,
        y: Math.sin(time * 1.1) * 0.004 * strength,
        yaw: Math.sin(time * 0.85) * 0.004 * strength,
        roll: (Math.sin(time * 1.7 + 0.2) * 0.012 + side * kick * 0.004) * strength,
    };
}
