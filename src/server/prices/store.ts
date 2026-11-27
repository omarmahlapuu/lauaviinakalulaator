import postgres from "postgres";
import type { PriceStore, Snapshot } from "./refresh";

// Shared only by server routes and native Netlify price-refresh functions.
let connection: ReturnType<typeof postgres> | undefined;
function database() {
    if (!process.env.DATABASE_URL) throw new Error("Price database is not configured");
    connection ??= postgres(process.env.DATABASE_URL, {
        max: 1, prepare: false, ssl: "require", connect_timeout: 3, idle_timeout: 10,
        connection: { statement_timeout: 2500 },
    });
    return connection;
}
export const priceStore: PriceStore = {
    async load() {
        const rows = await database()`select snapshot from public.price_snapshots where id = true`;
        return rows[0]?.snapshot as Snapshot | null ?? null;
    },
    async claim(slot, token) {
        const rows = await database()`insert into public.price_snapshots (id, lease_token, lease_until, attempted_at, status)
            values (true, ${token}::uuid, now() + interval '60 seconds', now(), 'running')
            on conflict (id) do update set lease_token = excluded.lease_token, lease_until = excluded.lease_until,
                attempted_at = now(), status = 'running'
            where (price_snapshots.lease_until is null or price_snapshots.lease_until <= now())
                and (${slot}::text is null or price_snapshots.last_slot is null or price_snapshots.last_slot < ${slot})
            returning snapshot`;
        return rows.length ? { snapshot: rows[0].snapshot as Snapshot | null } : null;
    },
    async finish(slot, token, snapshot, status) {
        const sql = database();
        const rows = await sql`update public.price_snapshots set
            snapshot = coalesce(${snapshot ? sql.json(snapshot) : null}::jsonb, snapshot),
            last_slot = coalesce(${slot}::text, last_slot), status = ${status}, finished_at = now(), lease_token = null, lease_until = null
            where id = true and lease_token = ${token}::uuid and lease_until > now() returning id`;
        return rows.length > 0;
    },
};
