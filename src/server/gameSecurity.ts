import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import type { GameId } from "../types";
import type { FinishReason } from "../game/gameResults";
import { TARA_TOTAL, TARA_VODKA_SLOTS, TARA_RULES_VERSION, TARA_LEVEL_TARGET, TARA_MAX_DURATION_MS, TARA_MAX_ITEMS, taraVodkaCount } from "../game/taraCatalog";
import { SNEAKY_BASE_LEVELS, SNEAKY_CAMPAIGN_VERSION, SNEAKY_LEVELS, SNEAKY_LEGACY_LEVELS, SNEAKY_V4_LEVELS } from "../game/sneakyLevels";
import { ninjaDifficulty, ninjaPreviousWaves, ninjaMaxLaunched, NINJA_RULES_VERSION, NINJA_MAX_DURATION_MS, NINJA_MAX_LEVEL, NINJA_MAX_LAUNCHED } from "../game/ninjaLevels";

export class ApiError extends Error {
    constructor(public status: number, message: string) { super(message); }
}
export type Ticket = { kind: "round"; id: string; player: string; nickname: string; game: GameId; started: number; expires: number };
type Identity = { kind: "player"; id: string; expires: number };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function normalizeGame(value: unknown = "ninja"): GameId {
    if (value === "ninja" || value === "sneaky" || value === "tara") return value;
    throw new ApiError(400, "Tundmatu mäng.");
}

export function normalizeNickname(value: unknown) {
    if (typeof value !== "string") throw new ApiError(400, "Sisesta hüüdnimi.");
    const name = value.normalize("NFKC").trim().replace(/\s+/g, " ");
    if (!/^[\p{L}\p{N} _.-]{2,20}$/u.test(name)) throw new ApiError(400, "Hüüdnimi peab olema 2–20 tähte või numbrit.");
    return name;
}

export function createSecurity(secret: string, now = Date.now) {
    if (secret.length < 32) throw new ApiError(503, "Edetabel pole veel seadistatud.");
    const sign = (value: Ticket | Identity) => {
        const payload = Buffer.from(JSON.stringify(value)).toString("base64url");
        return `${payload}.${createHmac("sha256", secret).update(payload).digest("base64url")}`;
    };
    const read = (token: string): Record<string, unknown> | null => {
        if (token.length > 2048) return null;
        const parts = token.split(".");
        if (parts.length !== 2) return null;
        const expected = createHmac("sha256", secret).update(parts[0]).digest("base64url");
        if (expected.length !== parts[1].length || !timingSafeEqual(Buffer.from(expected), Buffer.from(parts[1]))) return null;
        try {
            const data = JSON.parse(Buffer.from(parts[0], "base64url").toString());
            return data && typeof data === "object" && typeof data.expires === "number" && data.expires > now() ? data : null;
        } catch { return null; }
    };
    return {
        identity(cookie?: string) {
            const data = read(cookie || "");
            const id = data?.kind === "player" && typeof data.id === "string" && uuid.test(data.id) ? data.id : randomUUID();
            return { id, cookie: sign({ kind: "player", id, expires: now() + 365 * 86400_000 }) };
        },
        start(player: string, nickname: string, game: GameId = "ninja") {
            const ticket: Ticket = { kind: "round", id: randomUUID(), player, nickname: normalizeNickname(nickname), game: normalizeGame(game), started: now(), expires: now() + (game === "tara" ? TARA_MAX_DURATION_MS : game === "ninja" ? NINJA_MAX_DURATION_MS : 30 * 60_000) };
            return sign(ticket);
        },
        round(token: unknown, player: string): Ticket {
            const data = typeof token === "string" ? read(token) : null;
            if (!data || data.kind !== "round" || typeof data.id !== "string" || !uuid.test(data.id) || data.player !== player || typeof data.started !== "number" || data.started > now() || typeof data.nickname !== "string") {
                throw new ApiError(400, "Mänguseanss aegus. Alusta uut mängu.");
            }
            normalizeNickname(data.nickname);
            // Already-issued, signed slicing-game tickets did not carry a game field.
            return { ...data, game: normalizeGame(data.game) } as Ticket;
        },
        elapsed(ticket: Ticket) { return now() - ticket.started; },
    };
}

export type Result = { score: number; bestCombo: number; durationMs: number; mistakes: number; reason: FinishReason; details?: Record<string, number | number[]> };
export function validateResult(value: Record<string, unknown>, elapsed: number, game: GameId = "ninja"): Result {
    const { score, bestCombo, durationMs, mistakes, reason } = value;
    if (![score, bestCombo, durationMs, mistakes].every(Number.isSafeInteger)) throw new ApiError(400, "Vigane mängutulemus.");
    const result = { score, bestCombo, durationMs, mistakes, reason } as Result;
    if (result.durationMs < 500 || result.durationMs > elapsed + 1000) throw new ApiError(400, "Vigane mängutulemus.");
    if (game === "sneaky") {
        if (value.campaign === 2 || value.campaign === 3 || value.campaign === 4 || value.campaign === SNEAKY_CAMPAIGN_VERSION) {
            const levels = value.campaign === 2 ? SNEAKY_LEGACY_LEVELS : value.campaign === 3 ? SNEAKY_BASE_LEVELS : value.campaign === 4 ? SNEAKY_V4_LEVELS : SNEAKY_LEVELS;
            const { level, completed, dodges, levelScores } = value;
            const invalid = () => { throw new ApiError(400, "Vigane mängutulemus."); };
            if (![level, completed, dodges].every(Number.isSafeInteger) || (level as number) < 0 || (level as number) >= levels.length || !Array.isArray(levelScores) || levelScores.length !== levels.length || !levelScores.every(Number.isSafeInteger)) return invalid();
            const index = level as number, scores = levelScores as number[];
            const previousMs = levels.slice(0, index).reduce((sum, item) => sum + item.seconds * 1000, 0);
            const endMs = previousMs + levels[index].seconds * 1000;
            if (scores.some((shots, i) => shots < 0 || (i > index ? shots !== 0 : shots > Math.floor(((i < index ? levels[i].seconds * 1000 : result.durationMs - previousMs) + 50) / 1050)) || i < index && shots < levels[i].target) || scores.reduce((sum, shots) => sum + shots, 0) !== result.score || result.bestCombo !== 0 || result.durationMs > endMs + 100 || (dodges as number) < 0 || (dodges as number) > Math.floor(result.durationMs / 2500)) return invalid();
            const met = scores[index] >= levels[index].target;
            const atEnd = result.durationMs >= endMs - 100;
            const complete = reason === "complete" && index === levels.length - 1 && completed === levels.length && met && result.mistakes === 0 && atEnd;
            const timeout = reason === "time" && completed === index && !met && result.mistakes === 0 && atEnd;
            const caught = reason === "caught" && completed === index && result.mistakes === 1 && result.durationMs >= previousMs + 3000;
            if (!complete && !timeout && !caught) return invalid();
            return { ...result, details: { campaign: value.campaign as number, level: index, completed: completed as number, dodges: dodges as number, levelScores: [...scores] } };
        }
        if (value.campaign !== undefined) {
            const levels = SNEAKY_LEGACY_LEVELS;
            const { level, completed, dodges } = value;
            if (value.campaign !== 1 || ![level, completed, dodges].every(Number.isSafeInteger) || (level as number) < 0 || (level as number) >= levels.length) throw new ApiError(400, "Vigane mängutulemus.");
            const index = level as number, done = completed as number, config = levels[index];
            const previousShots = levels.slice(0, index).reduce((total, item) => total + item.target, 0), currentShots = result.score - previousShots;
            const maximumSeconds = levels.slice(0, index + 1).reduce((total, item) => total + item.seconds, 0);
            const minimumMs = previousShots * 1050 + config.seconds * 1000;
            const complete = reason === "complete" && index === levels.length - 1 && done === levels.length && result.score === 33 && result.mistakes === 0;
            const timeout = reason === "time" && done === index && currentShots >= 0 && currentShots < config.target && result.mistakes === 0 && result.durationMs >= minimumMs - 100;
            const caught = reason === "caught" && done === index && currentShots >= 0 && currentShots < config.target && result.mistakes === 1 && result.durationMs >= previousShots * 1050 + 3000;
            if ((!complete && !timeout && !caught) || result.bestCombo !== 0 || result.score < 0 || result.score > 33 || result.score > Math.floor((result.durationMs + 50) / 1050) || result.durationMs > maximumSeconds * 1000 + 100 || (dodges as number) < 0 || (dodges as number) > Math.floor(result.durationMs / 2500)) throw new ApiError(400, "Vigane mängutulemus.");
            return { ...result, details: { campaign: 1, level: index, completed: done, dodges: dodges as number } };
        }
        const dodges = value.dodges;
        if (!Number.isSafeInteger(dodges) || (dodges as number) < 0 || (dodges as number) > Math.floor(result.durationMs / 2900) || result.score < 0 || result.score > 42 || result.score > Math.floor((result.durationMs + 50) / 1050) || result.bestCombo !== 0 || result.durationMs > 45100 ||
            (reason === "time" ? result.durationMs < 44900 || result.mistakes !== 0 : reason !== "caught" || result.mistakes !== 1 || result.durationMs < 3000)) throw new ApiError(400, "Vigane mängutulemus.");
        return { ...result, details: { dodges: dodges as number } };
    }
    if (game === "tara") {
        const { recycled, saved, completed } = value;
        if (![recycled, saved, completed].every(Number.isSafeInteger)) throw new ApiError(400, "Vigane mängutulemus.");
        const r = recycled as number, s = saved as number, c = completed as number;
        const endless = value.rules === TARA_RULES_VERSION;
        if (value.rules !== undefined && !endless) throw new ApiError(400, "Vigane mängutulemus.");
        const vodkaSlots = endless ? taraVodkaCount(c) : TARA_VODKA_SLOTS.filter(slot => slot < c).length;
        const minimumTime = (c - 1) * 720 + s * 500 + r * 650;
        if (r < 0 || r > (endless ? TARA_MAX_ITEMS : 12) || s < 0 || s > vodkaSlots || c < 1 || c > (endless ? TARA_MAX_ITEMS : TARA_TOTAL) || r > c - vodkaSlots || r + s + result.mistakes !== c || result.mistakes < 0 || result.mistakes > 3 || result.bestCombo !== 0 || result.durationMs > (endless ? TARA_MAX_DURATION_MS : 1800000) || result.durationMs + 100 < minimumTime ||
            result.score < r * 10 + s * 15 || result.score > r * 40 + s * 15 || (result.score - s * 15) % 10 !== 0 ||
            (endless ? reason !== "mistakes" || result.mistakes !== 3 || !Number.isSafeInteger(value.level) || value.level !== 1 + Math.floor(r / TARA_LEVEL_TARGET) : reason === "complete" ? c !== TARA_TOTAL || result.mistakes >= 3 : reason !== "mistakes" || result.mistakes !== 3)) throw new ApiError(400, "Vigane mängutulemus.");
        return { ...result, details: { recycled: r, saved: s, completed: c, ...(endless ? { rules: TARA_RULES_VERSION, level: value.level as number } : {}) } };
    }
    if (value.rules !== undefined) {
        const { level, wave, cut, launched } = value;
        const invalid = () => { throw new ApiError(400, "Vigane mängutulemus."); };
        if (value.rules !== NINJA_RULES_VERSION || ![level, wave, cut, launched].every(Number.isSafeInteger)) return invalid();
        const l = level as number, w = wave as number, c = cut as number, n = launched as number;
        if (l < 1 || l > NINJA_MAX_LEVEL || w < 1 || w > ninjaDifficulty(l).waves || c < 0 || n < 3 || n > NINJA_MAX_LAUNCHED) return invalid();
        const previous = ninjaPreviousWaves(l), waves = previous + w;
        if (n < waves * 2 || n > ninjaMaxLaunched(l, w) || c + 3 > n || (l > 1 && c < previous + 2)
            || result.durationMs > NINJA_MAX_DURATION_MS || result.durationMs < 500 + (waves - 1) * 950 + (l - 1) * 2000
            || result.score < c * 10 || result.score > c * 30 || result.score % 5 !== 0
            || result.bestCombo < 0 || result.bestCombo > Math.min(200, c) || (result.score === 0) !== (result.bestCombo === 0)
            || reason !== "mistakes" || result.mistakes !== 3) return invalid();
        return { ...result, details: { rules:NINJA_RULES_VERSION, level:l, wave:w, cut:c, launched:n } };
    }
    if (result.score < 0 || result.score % 5 !== 0 || result.score > 6500 || result.bestCombo < 0 || result.bestCombo > 200 || result.bestCombo > result.score / 10 || (result.score === 0) !== (result.bestCombo === 0) || result.durationMs < 500 || result.durationMs > 45100 || result.durationMs > elapsed + 1000 || result.mistakes < 0 || result.mistakes > 3) {
        throw new ApiError(400, "Vigane mängutulemus.");
    }
    // The engine launches at most three targets every 650 ms; this is a generous plausibility bound, not replay verification.
    const maxTargets = Math.max(0, Math.floor((result.durationMs / 1000 - 0.5) / 0.65) + 1) * 3;
    if (result.score > maxTargets * 30 || (reason === "time" ? result.durationMs < 44900 || result.mistakes >= 3 : reason !== "mistakes" || result.mistakes !== 3)) throw new ApiError(400, "Vigane mängutulemus.");
    return result;
}

export type Period = "today" | "week" | "all";
export function periodSince(period: Period, now = new Date()) {
    // Calendar boundaries are Europe/Tallinn, including DST, regardless of the server's timezone.
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Tallinn", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
    const [y, m, d] = day.split("-").map(Number);
    const date = new Date(Date.UTC(y, m - 1, d));
    if (period === "week") date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
    return period === "all" ? null : date.toISOString().slice(0, 10);
}
