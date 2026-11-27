export type TaraKind = "limpa" | "arctic" | "mahl" | "vodka";
export const TARA_TOTAL = 15;
export const TARA_VODKA_SLOTS = [3, 8, 12] as const;
export const TARA_ORIGIN = { x: 0, y: 0.57, z: 3.7 };
export const TARA_SAFE = { x: 2.15, y: 0.55, z: 3.7 };
export const TARA_BIN = { radius: 0.64, height: 1.05, startZ: -1.8, farZ: -4.9 };
export const TARA_NAMES: Record<TaraKind, string> = { limpa: "Limpa", arctic: "Arctic", mahl: "Mahl", vodka: "Laua Viin" };
