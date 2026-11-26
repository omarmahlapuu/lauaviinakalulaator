export const idleRotationSpeed = (yaw: number) => {
    // Keep the front's central 90-degree arc slow; accelerate toward the side.
    const edge = Math.SQRT1_2;
    const away = Math.max(0, Math.min(1, (edge - Math.cos(yaw)) / edge));
    const blend = away * away * (3 - 2 * away);
    return 0.18 * (1 + 0.5 * blend);
};
