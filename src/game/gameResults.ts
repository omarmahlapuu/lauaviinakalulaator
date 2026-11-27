import type { GameId } from "../types";

export const GAME_NAMES: Record<GameId, string> = { ninja: "Ära puutu laudurit!", sneaky: "Vahele jäid!", tara: "Taara Kuningas" };
export type FinishReason = "time" | "mistakes" | "caught" | "complete";
export type ScoreSubmission = {
    score: number; bestCombo: number; durationMs: number; mistakes: number; reason: FinishReason;
    dodges?: number; recycled?: number; saved?: number; completed?: number;
    campaign?: number; level?: number;
    levelScores?: number[];
    rules?: number;
    wave?: number; cut?: number; launched?: number;
};
