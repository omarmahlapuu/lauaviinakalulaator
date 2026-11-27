import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";

const directory = new URL("../../supabase/migrations/", import.meta.url);
const migration = "20261127010000_create_game_scores.sql";
const sql = readFileSync(new URL(migration, directory), "utf8");
const pkg = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8"));

// Static contract guards only: these tests never load .env.local or execute SQL.
test("initial migration contains the complete current score-store contract", () => {
    assert(readdirSync(directory).includes(migration));
    for (const definition of ["id uuid primary key", "player_id uuid not null", "nickname text not null", "score integer not null", "best_combo integer not null", "duration_ms integer not null", "mistakes integer not null", "reason text not null", "created_at timestamptz not null default now()"])
        assert(sql.includes(definition), definition);
    assert.match(sql, /create table public\.game_scores\s*\(/);
    assert.doesNotMatch(sql, /create table if not exists/i);
});
test("database bounds mirror the existing API rather than allowing invalid scores", () => {
    for (const expression of ["char_length(nickname) between 2 and 20", "score between 0 and 6500", "score % 5 = 0", "best_combo between 0 and 200", "best_combo <= score / 10", "(score = 0) = (best_combo = 0)", "duration_ms between 500 and 45100", "mistakes between 0 and 3", "reason = 'time'", "duration_ms >= 44900", "reason = 'mistakes' and mistakes = 3"])
        assert(sql.includes(expression), expression);
});
test("table has RLS, no public policies, and no browser-role privileges", () => {
    assert.match(sql, /alter table public\.game_scores enable row level security;/i);
    assert.match(sql, /revoke all privileges on table public\.game_scores from public, anon, authenticated, service_role;/i);
    assert.match(sql, /grant select, insert on table public\.game_scores to postgres;/i);
    assert.doesNotMatch(sql, /create policy|disable row level security|grant .* to (?:anon|authenticated|public|service_role)/i);
});
test("migration indexes support period filtering and best-per-player ranking", () => {
    assert.match(sql, /on public\.game_scores \(created_at desc\)/i);
    assert.match(sql, /on public\.game_scores \(player_id, score desc, best_combo desc, created_at asc, id asc\)/i);
    assert.doesNotMatch(sql, /\b(?:drop|truncate|delete|insert into|create extension)\b/i);
});
test("remote migration commands are explicit, pinned, and never startup hooks", () => {
    assert.equal(pkg.scripts["db:plan"], "npx --yes supabase@3.4.0 db push --remote --dry-run");
    assert.equal(pkg.scripts["db:migrate"], "npx --yes supabase@3.4.0 db push --remote");
    for (const name of ["dev", "build", "start", "test", "predev", "prebuild", "prestart", "postinstall", "prepare"])
        assert.doesNotMatch(pkg.scripts[name] || "", /db:migrate|db push|db reset|migration up/);
    assert.match(readFileSync(new URL("../../supabase/config.toml", import.meta.url), "utf8"), /\[db\.seed\]\s+enabled = false/);
});

test("all-games migration extends the table without replacing old scores", () => {
    const extension = readFileSync(new URL("20261127020000_enable_all_game_scores.sql", directory), "utf8");
    assert.match(extension, /add column game_id text not null default 'ninja'/);
    assert.match(extension, /add column details jsonb not null default '\{\}'::jsonb/);
    assert.doesNotMatch(extension, /drop table|truncate|delete from|disable row level security|grant .* to anon/i);
    for (const game of ["ninja", "sneaky", "tara"]) assert(extension.includes(`when '${game}' then`));
    assert.match(extension, /check \(coalesce\(/); assert.match(extension, /on public\.game_scores \(game_id, player_id, score desc/);
    const store = readFileSync(new URL("../../src/server/scoreStore.ts", import.meta.url), "utf8");
    assert(store.includes("where game_id = ${game}")); assert(store.includes("${ticket.game}"));
});
