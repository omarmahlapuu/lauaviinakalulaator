import "server-only";
import { createGameApi } from "./gameApi";
import { scoreStore } from "./scoreStore";

export const gameApi = createGameApi(scoreStore, () => ({
    secret: process.env.GAME_SECRET || "",
    origins: (process.env.APP_ORIGINS || "").split(",").map(value => value.trim()).filter(Boolean),
    production: process.env.NODE_ENV === "production",
}));
