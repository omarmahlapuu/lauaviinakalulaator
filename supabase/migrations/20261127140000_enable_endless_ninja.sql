-- Generated with explicit permission for review only. Not applied by Codex.
-- Preserve all historical game rules and bounds, including endless Taara.
do $migration$
declare
    previous_rule text;
    previous_score_bounds text;
    previous_duration_bounds text;
    endless_rule text := $rule$
        case when game_id = 'ninja' and details -> 'rules' = '2'::jsonb then
            reason = 'mistakes' and mistakes = 3
            and details - 'rules' - 'level' - 'wave' - 'cut' - 'launched' = '{}'::jsonb
            and jsonb_typeof(details -> 'level') = 'number'
            and jsonb_typeof(details -> 'wave') = 'number'
            and jsonb_typeof(details -> 'cut') = 'number'
            and jsonb_typeof(details -> 'launched') = 'number'
            and (details ->> 'level')::integer between 1 and 100000
            and (details ->> 'wave')::integer between 1 and least(8, 4 + ((details ->> 'level')::integer - 1) / 2)
            and (details ->> 'launched')::integer between 3 and 4000000
            and (details ->> 'cut')::integer between 0 and (details ->> 'launched')::integer - 3
            and (details ->> 'launched')::integer >= 2 * (
                case when (details ->> 'level')::integer <= 9
                    then (array[0,4,8,13,18,24,30,37,44])[(details ->> 'level')::integer]
                    else 44 + ((details ->> 'level')::integer - 9) * 8 end
                + (details ->> 'wave')::integer)
            and (details ->> 'launched')::integer <= (
                case when (details ->> 'level')::integer <= 9
                    then (array[0,8,16,26,41,59,77,98,126])[(details ->> 'level')::integer]
                    else 126 + ((details ->> 'level')::integer - 9) * 32 end
                + (details ->> 'wave')::integer * case when (details ->> 'level')::integer < 4 then 2
                    when (details ->> 'level')::integer < 8 then 3 else 4 end)
            and ((details ->> 'level')::integer = 1 or (details ->> 'cut')::integer >= 2 +
                case when (details ->> 'level')::integer <= 9
                    then (array[0,4,8,13,18,24,30,37,44])[(details ->> 'level')::integer]
                    else 44 + ((details ->> 'level')::integer - 9) * 8 end)
            and duration_ms between 500 and 604800000
            and duration_ms >= 500 + (
                case when (details ->> 'level')::integer <= 9
                    then (array[0,4,8,13,18,24,30,37,44])[(details ->> 'level')::integer]
                    else 44 + ((details ->> 'level')::integer - 9) * 8 end
                + (details ->> 'wave')::integer - 1) * 950
                + ((details ->> 'level')::integer - 1) * 2000
            and score between (details ->> 'cut')::integer * 10 and (details ->> 'cut')::integer * 30
            and score % 5 = 0
            and best_combo between 0 and least(200, (details ->> 'cut')::integer)
            and ((score = 0) = (best_combo = 0))
        else false end
    $rule$;
begin
    select pg_get_expr(c.conbin, c.conrelid) into strict previous_rule
    from pg_constraint c where c.conrelid = 'public.game_scores'::regclass
        and c.conname = 'game_scores_game_rules' and c.contype = 'c';
    select pg_get_expr(c.conbin, c.conrelid) into strict previous_score_bounds
    from pg_constraint c where c.conrelid = 'public.game_scores'::regclass
        and c.conname = 'game_scores_score_bounds' and c.contype = 'c';
    select pg_get_expr(c.conbin, c.conrelid) into strict previous_duration_bounds
    from pg_constraint c where c.conrelid = 'public.game_scores'::regclass
        and c.conname = 'game_scores_duration_bounds' and c.contype = 'c';

    execute format(
        'alter table public.game_scores
            drop constraint game_scores_game_rules,
            add constraint game_scores_game_rules check (coalesce((%s), false) or coalesce((%s), false)),
            drop constraint game_scores_score_bounds,
            add constraint game_scores_score_bounds check (coalesce((%s), false) or
                (game_id = ''ninja'' and details -> ''rules'' = ''2''::jsonb and score between 0 and 120000000)),
            drop constraint game_scores_duration_bounds,
            add constraint game_scores_duration_bounds check (coalesce((%s), false) or
                (game_id = ''ninja'' and details -> ''rules'' = ''2''::jsonb and duration_ms between 500 and 604800000))',
        previous_rule, endless_rule, previous_score_bounds, previous_duration_bounds
    );
end;
$migration$;
