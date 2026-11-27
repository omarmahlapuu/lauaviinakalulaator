-- Current prices and refresh coordination only; existing game scores are untouched.
create table public.price_snapshots (
    id boolean primary key default true check (id = true),
    snapshot jsonb,
    last_slot text check (last_slot ~ '^\d{4}-\d{2}-\d{2}T(06|12|17)$'),
    lease_token uuid,
    lease_until timestamptz,
    attempted_at timestamptz not null,
    finished_at timestamptz,
    status text not null check (status in ('running', 'ok', 'partial', 'failed')),
    constraint price_snapshots_payload check (snapshot is null or coalesce(
        jsonb_typeof(snapshot) = 'object'
        and jsonb_typeof(snapshot -> 'sources') = 'array'
        and jsonb_typeof(snapshot -> 'scrapedAt') = 'string', false)),
    constraint price_snapshots_lease check (
        (status = 'running' and lease_token is not null and lease_until is not null)
        or (status <> 'running' and lease_token is null and lease_until is null))
);

alter table public.price_snapshots enable row level security;
revoke all privileges on table public.price_snapshots from public, anon, authenticated, service_role;
grant select, insert, update on table public.price_snapshots to postgres;

comment on table public.price_snapshots is
    'Singleton current shop-price snapshot. Server-only reads/writes; scheduled refresh uses a renewable-slot lease. No schema changes run at application startup.';
