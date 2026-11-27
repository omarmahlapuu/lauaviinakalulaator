-- Initial schema for the existing slicing-game leaderboard API.
-- Apply with the Supabase CLI only after reviewing the linked project.
-- Deliberately fail if this table already exists instead of accepting an unknown schema.
create table public.game_scores (
    id uuid primary key,
    player_id uuid not null,
    nickname text not null,
    score integer not null,
    best_combo integer not null,
    duration_ms integer not null,
    mistakes integer not null,
    reason text not null,
    created_at timestamptz not null default now(),

    constraint game_scores_nickname_length check (char_length(nickname) between 2 and 20),
    constraint game_scores_nickname_trimmed check (nickname = btrim(nickname)),
    constraint game_scores_nickname_no_controls check (nickname !~ '[[:cntrl:]]'),
    constraint game_scores_score_bounds check (score between 0 and 6500 and score % 5 = 0),
    constraint game_scores_combo_bounds check (best_combo between 0 and 200 and best_combo <= score / 10),
    constraint game_scores_combo_consistent check ((score = 0) = (best_combo = 0)),
    constraint game_scores_duration_bounds check (duration_ms between 500 and 45100),
    constraint game_scores_mistakes_bounds check (mistakes between 0 and 3),
    constraint game_scores_finish_reason check (
        (reason = 'time' and duration_ms >= 44900 and mistakes < 3)
        or (reason = 'mistakes' and mistakes = 3)
    )
);

-- Browsers access our validated Next.js API, never Supabase's Data API directly.
alter table public.game_scores enable row level security;
revoke all privileges on table public.game_scores from public, anon, authenticated, service_role;
grant select, insert on table public.game_scores to postgres;

create index game_scores_created_at_idx
    on public.game_scores (created_at desc);

create index game_scores_player_best_idx
    on public.game_scores (player_id, score desc, best_combo desc, created_at asc, id asc);

comment on table public.game_scores is
    'Slicing-game round results. Server-only access; nicknames are display names, not accounts.';
