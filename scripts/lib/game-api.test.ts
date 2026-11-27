import assert from "node:assert/strict";
import { test } from "node:test";
import { NextRequest } from "next/server";
import { createSecurity, normalizeNickname, periodSince, validateResult, type Ticket } from "../../src/server/gameSecurity";
import { createGameApi } from "../../src/server/gameApi";
import type { ScoreStore } from "../../src/server/scoreStore";
import { createHmac, randomUUID } from "node:crypto";
import { normalizeGame, type Result } from "../../src/server/gameSecurity";
import { SneakyRound } from "../../src/game/sneakyRound";
import { TaraRound } from "../../src/game/taraRound";
import type { GameId } from "../../src/types";

const secret = "test-only-secret-not-for-production-123456789";
test("nicknames normalize Estonian text and reject markup, controls, bad lengths", () => {
    assert.equal(normalizeNickname("  Õlle  sõber "), "Õlle sõber");
    for (const value of [null, "a", "x".repeat(21), "<script>", "a\u202Eb", "a💀b"]) assert.throws(() => normalizeNickname(value));
});
test("signed identities persist and tampered cookies get a new identity", () => {
    const security = createSecurity(secret);
    const first = security.identity();
    assert.equal(security.identity(first.cookie).id, first.id);
    assert.notEqual(security.identity(`${first.cookie}x`).id, first.id);
    assert.throws(() => createSecurity("short"));
});
test("round tickets bind player, nickname and expiry, and cannot be forged", () => {
    let now = 1000;
    const security = createSecurity(secret, () => now), player = security.identity().id;
    const token = security.start(player, "Laudur");
    assert.equal(security.round(token, player).nickname, "Laudur");
    assert.throws(() => security.round(token, security.identity().id));
    assert.throws(() => security.round(`${token}x`, player));
    now += 30 * 60_000;
    assert.throws(() => security.round(token, player));
});
const result = { score: 100, bestCombo: 2, durationMs: 45000, mistakes: 0, reason: "time" };
test("results reject inflated scores, impossible durations, incomplete games and malformed values", () => {
    assert.deepEqual(validateResult(result, 46000), result);
    assert.equal(validateResult({ ...result, score: 0, bestCombo: 0, durationMs: 2500, mistakes: 3, reason: "mistakes" }, 3000).score, 0);
    for (const patch of [{ score: 100000 }, { score: 12 }, { score: "100" }, { bestCombo: -1 }, { durationMs: 46000 }, { durationMs: 2000 }, { mistakes: 3 }, { reason: "quit" }, { bestCombo: 100 }]) {
        assert.throws(() => validateResult({ ...result, ...patch }, 46000));
    }
    assert.throws(() => validateResult(result, 3000));
});
test("calendar periods follow Tallinn midnight, Monday and DST", () => {
    assert.equal(periodSince("today", new Date("2026-11-26T22:30:00Z")), "2026-11-27");
    assert.equal(periodSince("week", new Date("2026-11-26T22:30:00Z")), "2026-11-23");
    assert.equal(periodSince("today", new Date("2026-06-01T21:30:00Z")), "2026-06-02");
    assert.equal(periodSince("all"), null);
});
function setup() {
    const saved = new Set<string>();
    const records: { ticket: Ticket; result: Result }[] = [], selectedGames: GameId[] = [];
    let available = true;
    const store: ScoreStore = {
        async available() { if (!available) throw new Error("missing table"); },
        async save(ticket: Ticket, result: Result) { const fresh = !saved.has(ticket.id); saved.add(ticket.id); if (fresh) records.push({ ticket, result }); return fresh; },
        async leaders(_period, player, game) {
            if (!available) throw new Error("database offline"); selectedGames.push(game);
            return records.length ? records.filter(row => row.ticket.game === game).map(row => ({ nickname: row.ticket.nickname, score: row.result.score, bestCombo: row.result.bestCombo, mine: row.ticket.player === player })) : [{ nickname: "Õnne", score: 100, bestCombo: 2, mine: true }];
        },
    };
    const api = createGameApi(store, () => ({ secret, origins: ["https://game.test"], production: true }));
    const request = (path: string, body?: unknown, cookie = "", origin = "https://game.test") => new NextRequest(`https://api.test/api/${path}`, {
        method: body === undefined ? "GET" : "POST", headers: { origin, cookie, "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { api, request, saved, records, selectedGames, offline: () => { available = false; } };
}
test("API start + finish is cookie-bound and replay-safe", async () => {
    const { api, request, saved } = setup();
    const start = await api(request("games", { nickname: "Testija" }), "start");
    assert.equal(start.status, 200);
    const cookie = start.headers.get("set-cookie")!.split(";")[0];
    assert.match(start.headers.get("set-cookie")!, /HttpOnly/i);
    assert.match(start.headers.get("set-cookie")!, /Secure/i);
    const token = (await start.json()).token;
    // Token age for an honest completed round, using the same player identity.
    const security = createSecurity(secret, () => Date.now() - 46000);
    const player = createSecurity(secret).identity(cookie.split("=")[1]).id;
    const completedToken = security.start(player, "Testija");
    assert.equal((await api(request("games/finish", { ...result, token }, cookie), "finish")).status, 400);
    const finish = await api(request("games/finish", { ...result, token: completedToken }, cookie), "finish");
    assert.deepEqual(await finish.json(), { saved: true, duplicate: false });
    const duplicate = await api(request("games/finish", { ...result, token: completedToken }, cookie), "finish");
    assert.deepEqual(await duplicate.json(), { saved: false, duplicate: true });
    assert.equal(saved.size, 1);
    assert.equal((await api(request("games/finish", { ...result, token: completedToken }), "finish")).status, 400);
});
test("API origin allowlist permits split hosting but rejects other origins and invalid payloads", async () => {
    const { api, request } = setup();
    assert.equal((await api(request("games", { nickname: "Test" }, "", "https://evil.test"), "start")).status, 403);
    assert.equal((await api(request("games", { nickname: "x" }), "start")).status, 400);
    assert.equal((await api(request("games", { nickname: "x".repeat(5000) }), "start")).status, 413);
    const broken = new NextRequest("https://api.test/api/games", { method: "POST", headers: { origin: "https://game.test", "content-type": "application/json" }, body: "{" });
    assert.equal((await api(broken, "start")).status, 400);
});
test("leaderboard is uncached, periods are checked and database failure is explicit", async () => {
    const { api, request, offline } = setup();
    const response = await api(request("leaderboard?period=week"), "leaders");
    assert.equal(response.status, 200);
    assert.match(response.headers.get("cache-control")!, /no-store/);
    assert.equal((await response.json()).entries[0].nickname, "Õnne");
    assert.equal((await api(request("leaderboard?period=year"), "leaders")).status, 400);
    offline();
    assert.equal((await api(request("leaderboard"), "leaders")).status, 503);
    assert.equal((await api(request("games", { nickname: "Test" }), "start")).status, 503);
});
test("per-player burst limit rejects excessive starts", async () => {
    const { api, request } = setup();
    const identity = createSecurity(secret).identity();
    const cookie = `lv-player=${identity.cookie}`;
    for (let i = 0; i < 20; i++) assert.equal((await api(request("games", { nickname: "Test" }, cookie), "start")).status, 200);
    assert.equal((await api(request("games", { nickname: "Test" }, cookie), "start")).status, 429);
});

test("only supported game identifiers are accepted, with legacy ninja as default", () => {
    assert.equal(normalizeGame(), "ninja");
    for (const game of ["ninja", "sneaky", "tara"]) assert.equal(normalizeGame(game), game);
    for (const value of ["", null, "other", "TARA", 1]) assert.throws(() => normalizeGame(value));
});
test("signed tickets carry their game and old signed slicing tickets remain valid", () => {
    const security = createSecurity(secret), player = security.identity().id;
    for (const game of ["ninja", "sneaky", "tara"] as const) assert.equal(security.round(security.start(player, "Test", game), player).game, game);
    const data = { kind: "round", id: randomUUID(), player, nickname: "Test", started: Date.now() - 1000, expires: Date.now() + 10000 };
    const payload = Buffer.from(JSON.stringify(data)).toString("base64url"), signature = createHmac("sha256", secret).update(payload).digest("base64url");
    assert.equal(security.round(`${payload}.${signature}`, player).game, "ninja");
});
const sneakyResult = { score: 3, bestCombo: 0, durationMs: 4200, mistakes: 1, reason: "caught", dodges: 0 };
const taraResult = { score: 165, bestCombo: 0, durationMs: 40000, mistakes: 0, reason: "complete", recycled: 12, saved: 3, completed: 15 };
test("sneaky validation accepts real caught/time outcomes and rejects impossible sips or dodges", () => {
    const round = new SneakyRound(() => 0.5); round.start(); round.hold(true);
    for (let i = 0; i < 600 && round.snapshot.phase === "running"; i++) round.update(1 / 120);
    const actual = { ...sneakyResult, score: round.snapshot.score, durationMs: Math.round(round.elapsed * 1000), dodges: round.snapshot.dodges };
    assert.equal(validateResult(actual, actual.durationMs + 100, "sneaky").score, actual.score);
    assert.deepEqual(validateResult(sneakyResult, 5000, "sneaky").details, { dodges: 0 });
    assert.equal(validateResult({ ...sneakyResult, score: 20, reason: "time", mistakes: 0, durationMs: 45000, dodges: 6 }, 46000, "sneaky").score, 20);
    for (const patch of [{ score: 43 }, { score: 20 }, { bestCombo: 1 }, { dodges: 9 }, { dodges: -1 }, { reason: "mistakes" }, { reason: "time" }, { mistakes: 0 }, { durationMs: 2500 }]) assert.throws(() => validateResult({ ...sneakyResult, ...patch }, 46000, "sneaky"));
});
test("tara validation accepts real physics rounds and rejects inconsistent totals, scores or queue slots", () => {
    const round = new TaraRound(() => 0.99); round.start();
    for (let item = 0; item < 15; item++) {
        if (round.snapshot.current === "vodka") round.placeAside(); else round.flick(0, 0.42 + round.snapshot.recycled * 0.026);
        for (let frame = 0; frame < 600 && round.snapshot.mode !== "result"; frame++) round.update(1 / 120);
        if (item < 14) for (let frame = 0; frame < 100; frame++) round.update(1 / 120);
    }
    const state = round.snapshot, actual = { score: state.score, bestCombo: 0, durationMs: round.durationMs, mistakes: state.mistakes, reason: state.reason, recycled: state.recycled, saved: state.saved, completed: state.completed };
    assert.equal(validateResult(actual, round.durationMs + 100, "tara").score, 165); round.dispose();
    assert.deepEqual(validateResult(taraResult, 41000, "tara").details, { recycled: 12, saved: 3, completed: 15 });
    assert.equal(validateResult({ ...taraResult, score: 0, durationMs: 1500, reason: "mistakes", mistakes: 3, completed: 3, saved: 0, recycled: 0 }, 2000, "tara").score, 0);
    for (const patch of [{ score: 166 }, { score: 600 }, { recycled: 13 }, { saved: 4 }, { completed: 14 }, { durationMs: 1000 }, { bestCombo: 1 }, { reason: "caught" }, { mistakes: 3 }]) assert.throws(() => validateResult({ ...taraResult, ...patch }, 50000, "tara"));
    assert.throws(() => validateResult({ ...taraResult, score: 45, reason: "mistakes", saved: 3, recycled: 0, mistakes: 3, completed: 6 }, 50000, "tara"));
});
test("all games save to their own category and leaderboard requests stay game-scoped", async () => {
    const { api, request, records, selectedGames } = setup(), security = createSecurity(secret), identity = security.identity();
    const cookie = `lv-player=${identity.cookie}`;
    for (const [game, submission] of [["ninja", result], ["sneaky", sneakyResult], ["tara", taraResult]] as const) {
        const start = await api(request("games", { nickname: "Mängija", game }, cookie), "start"); assert.equal(start.status, 200);
        const fresh = (await start.json()).token; assert.equal(security.round(fresh, identity.id).game, game);
        const token = createSecurity(secret, () => Date.now() - 60000).start(identity.id, "Mängija", game);
        const finish = await api(request("games/finish", { ...submission, token, game }, cookie), "finish"); assert.equal(finish.status, 200); assert.equal((await finish.json()).saved, true);
        const replay = await api(request("games/finish", { ...submission, token, game }, cookie), "finish"); assert.equal((await replay.json()).duplicate, true);
    }
    assert.deepEqual(records.map(record => record.ticket.game), ["ninja", "sneaky", "tara"]);
    for (const [game, score] of [["ninja", 100], ["sneaky", 3], ["tara", 165]] as const) {
        const board = await api(request(`leaderboard?game=${game}&period=all`, undefined, cookie), "leaders"); const data = await board.json();
        assert.equal(data.entries.length, 1); assert.equal(data.entries[0].score, score);
    }
    assert.deepEqual(selectedGames, ["ninja", "sneaky", "tara"]);
});
test("cross-game token reuse and unknown games are rejected before saving", async () => {
    const { api, request, records } = setup(), security = createSecurity(secret), identity = security.identity(), cookie = `lv-player=${identity.cookie}`;
    const token = createSecurity(secret, () => Date.now() - 60000).start(identity.id, "Mängija", "sneaky");
    assert.equal((await api(request("games/finish", { ...result, token, game: "ninja" }, cookie), "finish")).status, 400);
    assert.equal((await api(request("games/finish", { ...result, token }, cookie), "finish")).status, 400);
    assert.equal((await api(request("games", { nickname: "Mängija", game: "unknown" }, cookie), "start")).status, 400);
    assert.equal((await api(request("leaderboard?game=unknown", undefined, cookie), "leaders")).status, 400);
    assert.equal(records.length, 0);
});
