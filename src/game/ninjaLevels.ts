export const NINJA_RULES_VERSION = 2;
export const NINJA_BREAK_SECONDS = 2;
export const NINJA_MAX_DURATION_MS = 7 * 86400_000;
export const NINJA_MAX_LEVEL = 100_000;
export const NINJA_MAX_LAUNCHED = 4_000_000;

export function ninjaDifficulty(level: number) {
    const progress = 1 - Math.exp(-Math.max(0, level - 1) / 12);
    return {
        waves: Math.min(8, 4 + Math.floor((level - 1) / 2)),
        count: level < 4 ? 2 : level < 8 ? 3 : 4,
        interval: Math.max(0.95, 1.85 - 0.9 * progress),
        danger: level === 1 ? 0 : Math.min(0.36, 0.12 + progress * 0.24),
        gravity: 0.0013 * (1 + progress * 0.22),
    };
}

export function ninjaPreviousWaves(level: number) {
    const early = [0, 4, 8, 13, 18, 24, 30, 37, 44];
    return level <= 9 ? early[level - 1] : 44 + (level - 9) * 8;
}

export function ninjaMaxLaunched(level: number, wave: number) {
    const early = [0, 8, 16, 26, 41, 59, 77, 98, 126];
    return (level <= 9 ? early[level - 1] : 126 + (level - 9) * 32) + wave * ninjaDifficulty(level).count;
}
