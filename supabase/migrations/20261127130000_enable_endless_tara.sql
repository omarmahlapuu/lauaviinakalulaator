-- Generated with explicit permission for review only. Not applied by Codex.
-- Preserve historical game rules and permit versioned endless Taara results.
do $migration$
declare
    previous_rule text;
    endless_rule text := $rule$
        case when game_id = 'tara' and details -> 'rules' = '2'::jsonb then
            best_combo = 0 and reason = 'mistakes' and mistakes = 3
            and details - 'rules' - 'level' - 'recycled' - 'saved' - 'completed' = '{}'::jsonb
            and jsonb_typeof(details -> 'level') = 'number'
            and jsonb_typeof(details -> 'recycled') = 'number'
            and jsonb_typeof(details -> 'saved') = 'number'
            and jsonb_typeof(details -> 'completed') = 'number'
            and (details ->> 'completed')::integer between 1 and 1000000
            and (details ->> 'recycled')::integer between 0 and 1000000
            and (details ->> 'saved')::integer between 0 and 1000000
            and (details ->> 'level')::integer = 1 + (details ->> 'recycled')::integer / 5
            and (details ->> 'recycled')::integer + (details ->> 'saved')::integer + mistakes = (details ->> 'completed')::integer
            and (details ->> 'saved')::integer <= (
                (details ->> 'completed')::integer / 15 * 3
                + case when (details ->> 'completed')::integer % 15 >= 4 then 1 else 0 end
                + case when (details ->> 'completed')::integer % 15 >= 9 then 1 else 0 end
                + case when (details ->> 'completed')::integer % 15 >= 13 then 1 else 0 end)
            and (details ->> 'recycled')::integer <= (details ->> 'completed')::integer - (
                (details ->> 'completed')::integer / 15 * 3
                + case when (details ->> 'completed')::integer % 15 >= 4 then 1 else 0 end
                + case when (details ->> 'completed')::integer % 15 >= 9 then 1 else 0 end
                + case when (details ->> 'completed')::integer % 15 >= 13 then 1 else 0 end)
            and score between (details ->> 'recycled')::integer * 10 + (details ->> 'saved')::integer * 15
                and (details ->> 'recycled')::integer * 40 + (details ->> 'saved')::integer * 15
            and (score - (details ->> 'saved')::integer * 15) % 10 = 0
            and duration_ms between 500 and 604800000
            and duration_ms + 100 >= ((details ->> 'completed')::integer - 1) * 720
                + (details ->> 'saved')::integer * 500 + (details ->> 'recycled')::integer * 650
        else false end
    $rule$;
begin
    select pg_get_expr(c.conbin, c.conrelid) into strict previous_rule
    from pg_constraint c
    where c.conrelid = 'public.game_scores'::regclass
        and c.conname = 'game_scores_game_rules' and c.contype = 'c';

    execute format(
        'alter table public.game_scores drop constraint game_scores_game_rules,
            add constraint game_scores_game_rules check (coalesce((%s), false) or coalesce((%s), false))',
        previous_rule, endless_rule
    );

    alter table public.game_scores
        drop constraint game_scores_score_bounds,
        drop constraint game_scores_duration_bounds,
        add constraint game_scores_score_bounds check (score between 0 and
            case when game_id = 'tara' and details -> 'rules' = '2'::jsonb then 40000000 else 6500 end),
        add constraint game_scores_duration_bounds check (duration_ms between 500 and
            case when game_id = 'tara' and details -> 'rules' = '2'::jsonb then 604800000 else 1800000 end);
end;
$migration$;
