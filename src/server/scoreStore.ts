import "server-only";
import postgres from "postgres";
import { ApiError, periodSince, type Period, type Result, type Ticket } from "./gameSecurity";
import type { GameId } from "../types";

export type Leader = { nickname: string; score: number; bestCombo: number; mine: boolean };
export interface ScoreStore {
    available(): Promise<void>;
    save(ticket: Ticket, result: Result): Promise<boolean>;
    leaders(period: Period, player: string, game: GameId): Promise<Leader[]>;
}
let connection: ReturnType<typeof postgres> | undefined;
function database() {
    if (!process.env.DATABASE_URL) throw new ApiError(503, "Edetabel pole veel seadistatud.");
    // No schema management runs here or during application startup/build.
    connection ??= postgres(process.env.DATABASE_URL, { max: 1, prepare: false, connect_timeout: 5, idle_timeout: 20, ssl: "require" });
    return connection;
}
export const scoreStore: ScoreStore = {
    async available() { await database()`select game_id, details from public.game_scores limit 0`; },
    async save(ticket, result) {
        const sql = database();
        const rows = await sql`insert into public.game_scores (id, player_id, nickname, game_id, score, best_combo, duration_ms, mistakes, reason, details, created_at)
            values (${ticket.id}, ${ticket.player}, ${ticket.nickname}, ${ticket.game}, ${result.score}, ${result.bestCombo}, ${result.durationMs}, ${result.mistakes}, ${result.reason}, ${sql.json(result.details || {})}, now())
            on conflict (id) do nothing returning id`;
        return rows.length > 0;
    },
    async leaders(period, player, game) {
        const since = periodSince(period);
        const rows = await database()`select nickname, score, best_combo, player_id = ${player}::uuid as mine from (
            select distinct on (player_id) player_id, nickname, score, best_combo, created_at, id
            from public.game_scores where game_id = ${game} and (${since}::date is null or created_at >= (${since}::date::timestamp at time zone 'Europe/Tallinn'))
            order by player_id, score desc, best_combo desc, created_at asc, id asc
        ) best order by score desc, best_combo desc, created_at asc, id asc limit 20`;
        return rows.map(row => ({ nickname: row.nickname as string, score: row.score as number, bestCombo: row.best_combo as number, mine: row.mine as boolean }));
    },
};
