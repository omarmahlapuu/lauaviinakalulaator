import assert from "node:assert/strict";
import { test } from "node:test";
import { NextRequest } from "next/server";
import { createSecurity, normalizeNickname, periodSince, validateResult, type Ticket } from "../../src/server/gameSecurity";
import { createGameApi } from "../../src/server/gameApi";
import type { ScoreStore } from "../../src/server/scoreStore";
import { createHmac, randomUUID } from "node:crypto";
import { normalizeGame, type Result } from "../../src/server/gameSecurity";
import { SneakyRound } from "../../src/game/sneakyRound";
import { SNEAKY_CAMPAIGN_VERSION, SNEAKY_LEVELS } from "../../src/game/sneakyLevels";
import { TaraRound } from "../../src/game/taraRound";
import { NinjaRound } from "../../src/game/ninjaRound";
import { ninjaDifficulty, NINJA_MAX_DURATION_MS } from "../../src/game/ninjaLevels";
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
    const token = security.start(player, "Laudur", "sneaky");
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
    const round = new SneakyRound(() => 0.5); round.start();
    for (let i = 0; i < 120; i++) round.update(1 / 120);
    round.hold(true);
    for (let i = 0; i < 600 && round.snapshot.phase === "running"; i++) round.update(1 / 120);
    const actual = { ...sneakyResult, score: round.snapshot.score, durationMs: Math.round(round.elapsed * 1000), dodges: round.snapshot.dodges };
    assert.equal(validateResult(actual, actual.durationMs + 100, "sneaky").score, actual.score);
    assert.deepEqual(validateResult(sneakyResult, 5000, "sneaky").details, { dodges: 0 });
    assert.equal(validateResult({ ...sneakyResult, score: 20, reason: "time", mistakes: 0, durationMs: 45000, dodges: 6 }, 46000, "sneaky").score, 20);
    for (const patch of [{ score: 43 }, { score: 20 }, { bestCombo: 1 }, { dodges: 9 }, { dodges: -1 }, { reason: "mistakes" }, { reason: "time" }, { mistakes: 0 }, { durationMs: 2500 }]) assert.throws(() => validateResult({ ...sneakyResult, ...patch }, 46000, "sneaky"));
});
test("seven-level sneaky campaign results validate throughout and retain legacy compatibility", () => {
    const round = new SneakyRound(() => 0.5); round.start();
    for (let index = 0; index < SNEAKY_LEVELS.length; index++) {
        for (let frame = 0; frame < SNEAKY_LEVELS[index].seconds * 120 + 10 && round.snapshot.phase === "running"; frame++) {
            round.hold(round.snapshot.gaze === "away"); round.update(1 / 120);
        }
        assert.equal(round.snapshot.completed, index + 1);
        if (index < SNEAKY_LEVELS.length - 1) round.nextLevel();
    }
    const submission = { score: round.snapshot.score, bestCombo: 0, durationMs: Math.round(round.elapsed * 1000), mistakes: 0, reason: "complete", dodges: round.snapshot.dodges, campaign: SNEAKY_CAMPAIGN_VERSION, level: 6, completed: 7, levelScores: round.snapshot.levelScores };
    assert.equal(validateResult(submission, submission.durationMs + 500, "sneaky").details?.completed, 7);
    assert(submission.score >= 124); assert.equal(submission.durationMs, 312000);
    for (const patch of [{ score: 999 }, { level: 7 }, { completed: 6 }, { campaign: 6 }, { durationMs: 1000 }, { mistakes: 1 }, { level: -1 }, { dodges: 999 }, { reason: "time" }, { levelScores: [33, 0, 0, 0, 0, 0, 0] }, { levelScores: [3, 4] }]) assert.throws(() => validateResult({ ...submission, ...patch }, 313000, "sneaky"));
    const timeout = new SneakyRound(); timeout.start();
    for (let frame = 0; frame < 3601; frame++) timeout.update(1 / 120);
    assert.equal(validateResult({ ...submission, score: 0, level: 0, completed: 0, durationMs: 30000, reason: "time", dodges: timeout.snapshot.dodges, levelScores: [0, 0, 0, 0, 0, 0, 0] }, 31000, "sneaky").score, 0);
    assert.throws(() => validateResult({ ...submission, score: 0, level: 0, completed: 0, durationMs: 4000, reason: "time", dodges: 0, levelScores: [0, 0, 0, 0, 0, 0, 0] }, 31000, "sneaky"));
    assert.equal(validateResult({ ...sneakyResult, campaign: 1, level: 0, completed: 0, score: 2 }, 5000, "sneaky").score, 2);
    assert.equal(validateResult({ ...sneakyResult, campaign: 2, level: 0, completed: 0, levelScores: [3, 0, 0, 0, 0, 0] }, 5000, "sneaky").score, 3);
    assert.equal(validateResult({ ...submission, level: 1, completed: 1, score: 20, reason: "time", durationMs: 66000, dodges: 3, levelScores: [20, 0, 0, 0, 0, 0, 0] }, 67000, "sneaky").details?.completed, 1);
    assert.throws(() => validateResult({ ...submission, score: 122, levelScores: [2, 20, 20, 20, 20, 20, 20] }, 203000, "sneaky"));
    assert.equal(validateResult({ ...submission, campaign: 2, level: 5, completed: 6, score: 60, durationMs: 172000, dodges: 12, levelScores: [10, 10, 10, 10, 10, 10] }, 173000, "sneaky").details?.completed, 6);
    assert.equal(validateResult({ ...submission, campaign: 1, level: 5, completed: 6, score: 33, durationMs: 70000, dodges: 6 }, 71000, "sneaky").score, 33);
    const previous = { ...submission, campaign: 3, score: 36, durationMs: 202000, dodges: 10, levelScores: [3, 3, 4, 5, 6, 7, 8] };
    assert.equal(validateResult(previous, 203000, "sneaky").score, 36);
    assert.throws(() => validateResult({ ...previous, campaign: SNEAKY_CAMPAIGN_VERSION }, 203000, "sneaky"));
    assert.equal(validateResult({ ...submission, level: 0, completed: 0, score: 4, reason: "time", durationMs: 30000, dodges: 3, levelScores: [4, 0, 0, 0, 0, 0, 0] }, 31000, "sneaky").score, 4);
    assert.equal(validateResult({ ...submission, campaign: 4, score: 56, durationMs: 202000, dodges: 10, levelScores: [5, 5, 6, 8, 9, 11, 12] }, 203000, "sneaky").score, 56);
});
test("tara validation accepts real physics rounds and rejects inconsistent totals, scores or queue slots", () => {
    const round = new TaraRound(() => 0.99); round.start();
    for (let item = 0; item < 4; item++) {
        if (item === 0 || round.snapshot.current === "vodka") round.flick(0, 0.42); else round.placeAside();
        for (let frame = 0; frame < 600 && round.snapshot.mode !== "result"; frame++) round.update(1 / 120);
        if (item < 3) for (let frame = 0; frame < 100; frame++) round.update(1 / 120);
    }
    const state = round.snapshot, actual = { rules: 2, level: state.level, score: state.score, bestCombo: 0, durationMs: round.durationMs, mistakes: state.mistakes, reason: state.reason, recycled: state.recycled, saved: state.saved, completed: state.completed };
    assert.equal(validateResult(actual, round.durationMs + 100, "tara").score, 10); round.dispose();
    assert.deepEqual(validateResult(taraResult, 41000, "tara").details, { recycled: 12, saved: 3, completed: 15 });
    assert.equal(validateResult({ ...taraResult, score: 0, durationMs: 1500, reason: "mistakes", mistakes: 3, completed: 3, saved: 0, recycled: 0 }, 2000, "tara").score, 0);
    for (const patch of [{ score: 166 }, { score: 600 }, { recycled: 13 }, { saved: 4 }, { completed: 14 }, { durationMs: 1000 }, { bestCombo: 1 }, { reason: "caught" }, { mistakes: 3 }]) assert.throws(() => validateResult({ ...taraResult, ...patch }, 50000, "tara"));
    assert.throws(() => validateResult({ ...taraResult, score: 45, reason: "mistakes", saved: 3, recycled: 0, mistakes: 3, completed: 6 }, 50000, "tara"));
});
test("endless Tara accepts long runs and versioned totals while retaining legacy limits", () => {
    const submission = { rules: 2, level: 145, score: 9900, bestCombo: 0, durationMs: 3600000, mistakes: 3, reason: "mistakes", recycled: 720, saved: 180, completed: 903 };
    assert.deepEqual(validateResult(submission, 3600100, "tara").details, { rules: 2, level: 145, recycled: 720, saved: 180, completed: 903 });
    for(const patch of [{rules:1},{rules:3},{level:144},{level:146},{score:9901},{score:40000001},{durationMs:604800001},{durationMs:500},{mistakes:2},{reason:"complete"},{saved:181},{completed:1000001}]) {
        assert.throws(()=>validateResult({...submission,...patch},700000000,"tara"));
    }
    const {rules,level,...legacy}=submission; void rules; void level;
    assert.throws(()=>validateResult(legacy,3600100,"tara"));
});
test("endless games support long tickets without extending the timed sneaky campaign", () => {
    let now=0; const security=createSecurity(secret,()=>now), player=security.identity().id;
    const tara=security.start(player,"Test","tara"), ninja=security.start(player,"Test","ninja"), sneaky=security.start(player,"Test","sneaky");
    now=3600000; assert.equal(security.round(tara,player).game,"tara");assert.equal(security.round(ninja,player).game,"ninja");assert.throws(()=>security.round(sneaky,player));
    now=7*86400000;assert.throws(()=>security.round(tara,player));assert.throws(()=>security.round(ninja,player));
});
test("endless slicing validates real long runs and rejects inflated or inconsistent counters", () => {
    const game=new NinjaRound(800,600,()=>.5);game.start();
    for(let frame=0;frame<600*60;frame++) {
        game.update(1/60);
        for(const target of [...game.targets.values()]) if(target.kind!=="vodka"&&target.body.position.y<game.height-target.size/2)game.slice(target.body.position,target.body.position,frame+target.id);
        game.drainEvents();
    }
    for(let frame=0;frame<1000&&game.snapshot.phase!=="over";frame++)game.update(1/60);
    const state=game.snapshot,submission={rules:2,level:state.level,wave:state.wave,cut:state.cut,launched:state.launched,score:state.score,bestCombo:state.bestCombo,mistakes:state.mistakes,reason:state.reason,durationMs:Math.round(game.elapsed*1000)};
    assert.equal(state.phase,"over");assert(submission.score>6500);
    assert.deepEqual(validateResult(submission,submission.durationMs+100,"ninja").details,{rules:2,level:state.level,wave:state.wave,cut:state.cut,launched:state.launched});
    for(const patch of [{rules:3},{level:0},{level:100001},{wave:0},{wave:ninjaDifficulty(state.level).waves+1},{cut:state.launched},{launched:4000001},{score:state.cut*30+5},{score:1},{bestCombo:201},{reason:"time"},{mistakes:2},{durationMs:500},{durationMs:NINJA_MAX_DURATION_MS+1}]) assert.throws(()=>validateResult({...submission,...patch},NINJA_MAX_DURATION_MS+2000,"ninja"));
    const {rules,level,wave,cut,launched,...legacy}=submission;void rules;void level;void wave;void cut;void launched;
    assert.throws(()=>validateResult(legacy,submission.durationMs+100,"ninja"));game.dispose();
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
test("later higher scores use fresh round IDs and save for all three games", async () => {
    const { api, request, records } = setup(), identity = createSecurity(secret).identity();
    const cookie = `lv-player=${identity.cookie}`, security = createSecurity(secret, () => Date.now() - 60000);
    for (const [game, first, second] of [
        ["ninja", result, { ...result, score: 200 }],
        ["sneaky", { ...sneakyResult, score: 2 }, sneakyResult],
        ["tara", taraResult, { ...taraResult, score: 175 }],
    ] as const) {
        const firstToken = security.start(identity.id, "Replay Test", game), nextToken = security.start(identity.id, "Replay Test", game);
        assert.notEqual(firstToken, nextToken);
        for (const [token, submission] of [[firstToken, first], [nextToken, second]] as const) {
            const response = await api(request("games/finish", { ...submission, token, game }, cookie), "finish");
            assert.equal(response.status, 200); assert.equal((await response.json()).saved, true);
        }
        const saved = records.filter(row => row.ticket.game === game);
        assert.deepEqual(saved.map(row => row.result.score), [first.score, second.score]);
        const duplicate = await api(request("games/finish", { ...second, token: nextToken, game }, cookie), "finish");
        assert.equal((await duplicate.json()).duplicate, true);
    }
    assert.equal(records.length, 6); assert.equal(new Set(records.map(row => row.ticket.id)).size, 6);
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
