import type { BottleSize } from "../types";

export type ChaserId = "none" | "limpa" | "arctic" | "mahl";
export const modeledChasers: readonly string[] = ["limpa", "arctic", "mahl"];
export type Chaser = {
    id: ChaserId;
    name: string;
    volume?: string;
    perBottle: Record<BottleSize, number>;
};

export const chasers: Chaser[] = [
    { id: "none", name: "Ilma", perBottle: { 0.5: 0, 0.7: 0, 1: 0 } },
    { id: "limpa", name: "Limpa", volume: "1,5 L", perBottle: { 0.5: 1, 0.7: 1, 1: 2 } },
    { id: "arctic", name: "Arctic", volume: "1,5 L", perBottle: { 0.5: 1, 0.7: 1, 1: 2 } },
    { id: "mahl", name: "Mahl", volume: "1 L", perBottle: { 0.5: 1, 0.7: 1, 1: 2 } },
];
