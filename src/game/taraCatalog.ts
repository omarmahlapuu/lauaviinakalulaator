export type TaraKind = "limpa" | "arctic" | "mahl" | "vodka";
export const TARA_TOTAL = 15;
export const TARA_VODKA_SLOTS = [3, 8, 12] as const;
export const TARA_RULES_VERSION = 2;
export const TARA_LEVEL_TARGET = 5;
export const TARA_MAX_DURATION_MS = 7 * 86400_000;
export const TARA_MAX_ITEMS = 1_000_000;
export function taraVodkaCount(completed: number) {
    return Math.floor(completed / TARA_TOTAL) * TARA_VODKA_SLOTS.length + TARA_VODKA_SLOTS.filter(slot => slot < completed % TARA_TOTAL).length;
}
export function taraDifficulty(level: number, recycled = (level - 1) * TARA_LEVEL_TARGET) {
    const movingLevels = Math.max(0, level - 2);
    return {
        z: Math.max(TARA_BIN.farZ, TARA_BIN.startZ - Math.max(0, recycled) * 0.18),
        lane: recycled ? (recycled % 2 ? -1 : 1) * (0.55 + 0.35 * (1 - Math.exp(-recycled / 10))) : 0,
        amplitude: 2.1 * (1 - Math.exp(-movingLevels * 0.15)),
        speed: movingLevels ? Math.min(2.4, 0.55 + 1.85 * (1 - Math.exp(-(movingLevels - 1) * 0.1))) : 0,
    };
}
export const TARA_ORIGIN = { x: 0, y: 0.57, z: 3.7 };
export const TARA_SAFE = { x: 2.15, y: 0.55, z: 3.7 };
export const TARA_BIN = { radius: 0.64, height: 1.05, startZ: -1.8, farZ: -4.9 };
export const TARA_NAMES: Record<TaraKind, string> = { limpa: "Limpa", arctic: "Arctic", mahl: "Mahl", vodka: "Laua Viin" };
