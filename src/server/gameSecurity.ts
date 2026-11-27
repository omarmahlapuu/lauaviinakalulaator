import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import type { GameId } from "../types";
import type { FinishReason } from "../game/gameResults";
import { TARA_TOTAL, TARA_VODKA_SLOTS } from "../game/taraCatalog";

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
            const ticket: Ticket = { kind: "round", id: randomUUID(), player, nickname: normalizeNickname(nickname), game: normalizeGame(game), started: now(), expires: now() + 30 * 60_000 };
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

export type Result = { score: number; bestCombo: number; durationMs: number; mistakes: number; reason: FinishReason; details?: Record<string, number> };
export function validateResult(value: Record<string, unknown>, elapsed: number, game: GameId = "ninja"): Result {
    const { score, bestCombo, durationMs, mistakes, reason } = value;
    if (![score, bestCombo, durationMs, mistakes].every(Number.isSafeInteger)) throw new ApiError(400, "Vigane mängutulemus.");
    const result = { score, bestCombo, durationMs, mistakes, reason } as Result;
    if (result.durationMs < 500 || result.durationMs > elapsed + 1000) throw new ApiError(400, "Vigane mängutulemus.");
    if (game === "sneaky") {
        const dodges = value.dodges;
        if (!Number.isSafeInteger(dodges) || (dodges as number) < 0 || (dodges as number) > Math.floor(result.durationMs / 2900) || result.score < 0 || result.score > 42 || result.score > Math.floor((result.durationMs + 50) / 1050) || result.bestCombo !== 0 || result.durationMs > 45100 ||
            (reason === "time" ? result.durationMs < 44900 || result.mistakes !== 0 : reason !== "caught" || result.mistakes !== 1 || result.durationMs < 3000)) throw new ApiError(400, "Vigane mängutulemus.");
        return { ...result, details: { dodges: dodges as number } };
    }
    if (game === "tara") {
        const { recycled, saved, completed } = value;
        if (![recycled, saved, completed].every(Number.isSafeInteger)) throw new ApiError(400, "Vigane mängutulemus.");
        const r = recycled as number, s = saved as number, c = completed as number;
        const vodkaSlots = TARA_VODKA_SLOTS.filter(slot => slot < c).length;
        const minimumTime = (c - 1) * 720 + s * 500 + r * 650;
        if (r < 0 || r > 12 || s < 0 || s > vodkaSlots || c < 1 || c > TARA_TOTAL || r > c - vodkaSlots || r + s + result.mistakes !== c || result.mistakes < 0 || result.mistakes > 3 || result.bestCombo !== 0 || result.durationMs > 1800000 || result.durationMs + 100 < minimumTime ||
            result.score < r * 10 + s * 15 || result.score > r * 40 + s * 15 || (result.score - s * 15) % 10 !== 0 ||
            (reason === "complete" ? c !== TARA_TOTAL || result.mistakes >= 3 : reason !== "mistakes" || result.mistakes !== 3)) throw new ApiError(400, "Vigane mängutulemus.");
        return { ...result, details: { recycled: r, saved: s, completed: c } };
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
