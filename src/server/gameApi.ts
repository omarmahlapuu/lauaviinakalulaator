import { NextRequest, NextResponse } from "next/server";
import { ApiError, createSecurity, normalizeGame, normalizeNickname, validateResult, type Period } from "./gameSecurity";
import type { ScoreStore } from "./scoreStore";

type Config = { secret: string; origins: string[]; production: boolean };
// Best-effort per-instance throttling. Use the host's WAF for distributed abuse protection.
const buckets = new Map<string, { count: number; until: number }>();
function throttle(key: string, limit: number) {
    const now = Date.now();
    for (const [id, bucket] of buckets) if (bucket.until <= now) buckets.delete(id);
    const bucket = buckets.get(key) || { count: 0, until: now + 60_000 };
    if (bucket.count >= limit) throw new ApiError(429, "Liiga palju päringuid. Proovi minuti pärast.");
    if (buckets.size >= 5000 && !buckets.has(key)) throw new ApiError(429, "Proovi veidi hiljem.");
    bucket.count++; buckets.set(key, bucket);
}
export function createGameApi(store: ScoreStore, config: () => Config) {
    return async function handle(request: NextRequest, action: "start" | "finish" | "leaders") {
        const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
        try {
            const settings = config();
            if (action !== "leaders") {
                const origin = request.headers.get("origin");
                const allowed = settings.origins.length ? settings.origins : settings.production ? [] : [request.nextUrl.origin];
                if (!origin || !allowed.includes(origin)) throw new ApiError(403, "Päringu päritolu pole lubatud.");
                if (!(request.headers.get("content-type") || "").startsWith("application/json")) throw new ApiError(415, "Oodatud on JSON.");
            }
            const security = createSecurity(settings.secret);
            const identity = security.identity(request.cookies.get("lv-player")?.value);
            throttle(`${action}:${identity.id}`, action === "leaders" ? 60 : 20);
            let payload: unknown;
            if (action === "leaders") {
                const period = request.nextUrl.searchParams.get("period") || "all";
                if (!["today", "week", "all"].includes(period)) throw new ApiError(400, "Vigane ajavahemik.");
                const game = normalizeGame(request.nextUrl.searchParams.get("game") ?? undefined);
                payload = { entries: await store.leaders(period as Period, identity.id, game) };
            } else {
                // Bound streamed bodies as well as Content-Length; never buffer an unbounded request.
                const reader = request.body?.getReader();
                if (!reader) throw new ApiError(400, "Puuduv päring.");
                const chunks: Uint8Array[] = []; let size = 0;
                for (;;) {
                    const { done, value } = await reader.read(); if (done) break;
                    size += value.length;
                    if (size > 4096) { await reader.cancel(); throw new ApiError(413, "Päring on liiga suur."); }
                    chunks.push(value);
                }
                let body: Record<string, unknown>;
                try { body = JSON.parse(Buffer.concat(chunks).toString()); } catch { throw new ApiError(400, "Vigane JSON."); }
                if (!body || typeof body !== "object" || Array.isArray(body)) throw new ApiError(400, "Vigane päring.");
                if (action === "start") {
                    const nickname = normalizeNickname(body.nickname);
                    const game = normalizeGame(body.game);
                    await store.available();
                    payload = { token: security.start(identity.id, nickname, game) };
                } else {
                    const ticket = security.round(body.token, identity.id);
                    if (body.game !== undefined && normalizeGame(body.game) !== ticket.game) throw new ApiError(400, "Mänguseanss kuulub teisele mängule.");
                    const result = validateResult(body, security.elapsed(ticket), ticket.game);
                    // UUID primary key makes resubmissions idempotent across serverless instances.
                    const saved = await store.save(ticket, result);
                    payload = { saved, duplicate: !saved };
                }
            }
            const response = NextResponse.json(payload, { headers });
            response.cookies.set("lv-player", identity.cookie, { httpOnly: true, secure: settings.production || request.nextUrl.protocol === "https:", sameSite: "lax", path: "/api", maxAge: 365 * 86400 });
            return response;
        } catch (error) {
            if (!(error instanceof ApiError)) console.error("Leaderboard request failed", error instanceof Error ? error.name : "UnknownError");
            return NextResponse.json({ error: error instanceof ApiError ? error.message : "Edetabel pole praegu saadaval. Tulemus jäi sellesse brauserisse." }, { status: error instanceof ApiError ? error.status : 503, headers });
        }
    };
}
