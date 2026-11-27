-- Extend the existing table in place. Previously saved scores remain ninja scores.
alter table public.game_scores
    add column game_id text not null default 'ninja',
    add column details jsonb not null default '{}'::jsonb;

alter table public.game_scores
    drop constraint game_scores_score_bounds,
    drop constraint game_scores_combo_bounds,
    drop constraint game_scores_combo_consistent,
    drop constraint game_scores_duration_bounds,
    drop constraint game_scores_finish_reason,
    add constraint game_scores_game_id check (game_id in ('ninja', 'sneaky', 'tara')),
    add constraint game_scores_score_bounds check (score between 0 and 6500),
    add constraint game_scores_combo_bounds check (best_combo between 0 and 200),
    add constraint game_scores_duration_bounds check (duration_ms between 500 and 1800000),
    add constraint game_scores_details_object check (jsonb_typeof(details) = 'object'),
    add constraint game_scores_game_rules check (coalesce(
        case game_id
            when 'ninja' then
                score % 5 = 0 and best_combo <= score / 10
                and ((score = 0) = (best_combo = 0))
                and duration_ms <= 45100 and details = '{}'::jsonb
                and ((reason = 'time' and duration_ms >= 44900 and mistakes < 3)
                    or (reason = 'mistakes' and mistakes = 3))
            when 'sneaky' then
                score <= 42 and best_combo = 0 and duration_ms <= 45100
                and score <= floor((duration_ms + 50) / 1050.0)
                and details - 'dodges' = '{}'::jsonb
                and jsonb_typeof(details -> 'dodges') = 'number'
                and (details ->> 'dodges')::integer between 0 and duration_ms / 2900
                and ((reason = 'time' and duration_ms >= 44900 and mistakes = 0)
                    or (reason = 'caught' and duration_ms >= 3000 and mistakes = 1))
            when 'tara' then
                best_combo = 0
                and details - 'recycled' - 'saved' - 'completed' = '{}'::jsonb
                and jsonb_typeof(details -> 'recycled') = 'number'
                and jsonb_typeof(details -> 'saved') = 'number'
                and jsonb_typeof(details -> 'completed') = 'number'
                and (details ->> 'recycled')::integer between 0 and 12
                and (details ->> 'saved')::integer between 0 and 3
                and (details ->> 'completed')::integer between 1 and 15
                and (details ->> 'recycled')::integer + (details ->> 'saved')::integer + mistakes = (details ->> 'completed')::integer
                and (details ->> 'saved')::integer <= (
                    case when (details ->> 'completed')::integer >= 4 then 1 else 0 end
                    + case when (details ->> 'completed')::integer >= 9 then 1 else 0 end
                    + case when (details ->> 'completed')::integer >= 13 then 1 else 0 end)
                and (details ->> 'recycled')::integer <= (details ->> 'completed')::integer - (
                    case when (details ->> 'completed')::integer >= 4 then 1 else 0 end
                    + case when (details ->> 'completed')::integer >= 9 then 1 else 0 end
                    + case when (details ->> 'completed')::integer >= 13 then 1 else 0 end)
                and score between (details ->> 'recycled')::integer * 10 + (details ->> 'saved')::integer * 15
                    and (details ->> 'recycled')::integer * 40 + (details ->> 'saved')::integer * 15
                and (score - (details ->> 'saved')::integer * 15) % 10 = 0
                and duration_ms + 100 >= ((details ->> 'completed')::integer - 1) * 720
                    + (details ->> 'saved')::integer * 500 + (details ->> 'recycled')::integer * 650
                and ((reason = 'complete' and (details ->> 'completed')::integer = 15 and mistakes < 3)
                    or (reason = 'mistakes' and mistakes = 3))
            else false
        end, false));

-- Each game now has independent period filters and best-per-player rankings.
drop index public.game_scores_created_at_idx;
drop index public.game_scores_player_best_idx;
create index game_scores_game_created_at_idx on public.game_scores (game_id, created_at desc);
create index game_scores_game_player_best_idx
    on public.game_scores (game_id, player_id, score desc, best_combo desc, created_at asc, id asc);

-- RLS and the server-only grants from the initial migration remain unchanged.
comment on table public.game_scores is
    'Per-game round results for ninja, sneaky and tara. Access only through the validated server API.';
