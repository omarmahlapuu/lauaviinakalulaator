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
test("campaign migration preserves all legacy game rules and only replaces the score constraint", () => {
    const campaign = readFileSync(new URL("20261127080000_enable_sneaky_campaign.sql", directory), "utf8");
    const legacy = readFileSync(new URL("20261127020000_enable_all_game_scores.sql", directory), "utf8");
    assert.match(campaign, /drop constraint game_scores_game_rules/);
    assert.match(campaign, /details -> 'campaign' = '1'::jsonb/);
    assert.match(campaign, /score between 0 and 33/);
    assert.match(campaign, /array\[30,60,90,118,146,172\]/);
    assert.doesNotMatch(campaign, /drop table|truncate|delete from|insert into|add column|disable row level security|grant /i);
    for (const [start, end] of [["when 'ninja' then", "when 'sneaky' then"], ["when 'tara' then", "else false"]]) {
        const section = source => source.slice(source.indexOf(start), source.indexOf(end, source.indexOf(start)));
        assert.equal(section(campaign).trim(), section(legacy).trim());
    }
});
test("full-timer migration adds per-level scores while keeping old rules and schema intact", () => {
    const timed = readFileSync(new URL("20261127090000_enable_timed_sneaky_scores.sql", directory), "utf8");
    const legacy = readFileSync(new URL("20261127080000_enable_sneaky_campaign.sql", directory), "utf8");
    assert.match(timed, /details -> 'campaign' = '2'::jsonb/);
    assert.match(timed, /jsonb_array_length\(details -> 'levelScores'\) = 6/);
    assert.match(timed, /duration_ms >= 171900/);
    assert.match(timed, /array\[0,30,60,90,118,146\]/);
    const section = source => source.slice(source.indexOf("when 'ninja' then"), source.indexOf("else false")).replace(/--[^\n]*/g, "").replace(/\s+/g, " ").trim();
    assert.equal(section(timed), section(legacy));
    assert.doesNotMatch(timed, /drop table|truncate|delete from|insert into|add column|disable row level security|grant /i);
});
test("seven-level migration extends the existing trusted rule without rewriting historical migrations", () => {
    const seven = readFileSync(new URL("20261127100000_enable_seven_sneaky_levels.sql", directory), "utf8");
    assert.match(seven, /pg_get_expr\(c\.conbin, c\.conrelid\) into strict previous_rule/);
    assert.match(seven, /previous_rule, seven_level_rule/);
    assert.match(seven, /coalesce\(\(%s\), false\) or coalesce\(\(%s\), false\)/);
    assert.match(seven, /details -> 'campaign' = '3'::jsonb/);
    assert.match(seven, /jsonb_array_length\(details -> 'levelScores'\) = 7/);
    assert.match(seven, /array\[30,60,90,120,148,176,202\]/);
    assert.match(seven, /array\[3,3,4,5,6,7,8\]/);
    assert.doesNotMatch(seven, /drop table|truncate|delete from|insert into|add column|disable row level security|grant /i);
});
test("difficulty migration adds higher per-level quotas without changing historical rules", () => {
    const harder = readFileSync(new URL("20261127110000_increase_sneaky_difficulty.sql", directory), "utf8");
    assert.match(harder, /details -> 'campaign' = '4'::jsonb/);
    assert.match(harder, /array\[5,5,6,8,9,11,12\]/);
    assert.match(harder, /pg_get_expr\(c\.conbin, c\.conrelid\) into strict previous_rule/);
    assert.match(harder, /previous_rule, harder_rule/);
    assert.doesNotMatch(harder, /drop table|truncate|delete from|insert into|add column|disable row level security|grant /i);
});
test("expanded target migration matches the longer seven-level campaign and preserves prior rules", () => {
    const expanded = readFileSync(new URL("20261127120000_expand_sneaky_shot_targets.sql", directory), "utf8");
    assert.match(expanded, /details -> 'campaign' = '5'::jsonb/);
    assert.match(expanded, /array\[10,13,15,18,20,23,25\]/);
    assert.match(expanded, /array\[30,66,106,150,198,252,312\]/);
    assert.match(expanded, /array\[0,30,66,106,150,198,252\]/);
    assert.match(expanded, /previous_rule, expanded_rule/);
    assert.doesNotMatch(expanded, /drop table|truncate|delete from|insert into|add column|disable row level security|grant /i);
});
test("endless Tara migration preserves earlier rules and scopes expanded bounds to version two", () => {
    const endless = readFileSync(new URL("20261127130000_enable_endless_tara.sql", directory), "utf8");
    assert.match(endless, /game_id = 'tara' and details -> 'rules' = '2'::jsonb/);
    assert.match(endless, /previous_rule, endless_rule/);
    assert.match(endless, /pg_get_expr\(c\.conbin, c\.conrelid\) into strict previous_rule/);
    assert.match(endless, /then 40000000 else 6500 end/);
    assert.match(endless, /then 604800000 else 1800000 end/);
    assert.match(endless, /'level'\)::integer = 1 \+ \(details ->> 'recycled'\)::integer \/ 5/);
    assert.match(endless, /'completed'\)::integer \/ 15 \* 3/);
    assert.match(endless, /% 15 >= 4/); assert.match(endless, /% 15 >= 9/); assert.match(endless, /% 15 >= 13/);
    assert.doesNotMatch(endless, /drop table|truncate|delete from|insert into|add column|create index|disable row level security|grant /i);
});
test("endless slicing migration preserves all earlier constraints and mirrors the level catalog", () => {
    const endless=readFileSync(new URL("20261127140000_enable_endless_ninja.sql",directory),"utf8");
    assert.match(endless,/game_id = 'ninja' and details -> 'rules' = '2'::jsonb/);
    assert.match(endless,/previous_rule, endless_rule, previous_score_bounds, previous_duration_bounds/);
    assert.match(endless,/array\[0,4,8,13,18,24,30,37,44\]/);
    assert.match(endless,/array\[0,8,16,26,41,59,77,98,126\]/);
    assert.match(endless,/score between 0 and 120000000/);
    assert.match(endless,/duration_ms between 500 and 604800000/);
    assert.match(endless,/reason = 'mistakes' and mistakes = 3/);
    assert.equal((endless.match(/into strict previous_/g)||[]).length,3);
    assert.doesNotMatch(endless,/drop table|truncate|delete from|insert into|add column|create index|disable row level security|grant /i);
});
