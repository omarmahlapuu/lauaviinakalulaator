-- Generated with explicit permission for review only. Not applied by Codex.
-- Campaign v4 raises shot targets by 50%, rounded up, retaining all older rules.
do $migration$
declare
    previous_rule text;
    harder_rule text := $rule$
        case when game_id = 'sneaky' and details -> 'campaign' = '4'::jsonb then
            best_combo = 0
            and details - 'campaign' - 'level' - 'completed' - 'dodges' - 'levelScores' = '{}'::jsonb
            and jsonb_typeof(details -> 'level') = 'number'
            and jsonb_typeof(details -> 'completed') = 'number'
            and jsonb_typeof(details -> 'dodges') = 'number'
            and jsonb_typeof(details -> 'levelScores') = 'array'
            and jsonb_array_length(details -> 'levelScores') = 7
            and not jsonb_path_exists(details, '$.levelScores[*] ? (@.type() != "number")')
            and (details ->> 'level')::integer between 0 and 6
            and (details ->> 'dodges')::integer between 0 and duration_ms / 2500
            and duration_ms <= (array[30,60,90,120,148,176,202])[(details ->> 'level')::integer + 1] * 1000 + 100
            and (details -> 'levelScores' ->> 0)::integer between case when (details ->> 'level')::integer > 0 then 5 else 0 end and 28
            and (details -> 'levelScores' ->> 1)::integer between case when (details ->> 'level')::integer > 1 then 5 else 0 end and case when (details ->> 'level')::integer >= 1 then 28 else 0 end
            and (details -> 'levelScores' ->> 2)::integer between case when (details ->> 'level')::integer > 2 then 6 else 0 end and case when (details ->> 'level')::integer >= 2 then 28 else 0 end
            and (details -> 'levelScores' ->> 3)::integer between case when (details ->> 'level')::integer > 3 then 8 else 0 end and case when (details ->> 'level')::integer >= 3 then 28 else 0 end
            and (details -> 'levelScores' ->> 4)::integer between case when (details ->> 'level')::integer > 4 then 9 else 0 end and case when (details ->> 'level')::integer >= 4 then 26 else 0 end
            and (details -> 'levelScores' ->> 5)::integer between case when (details ->> 'level')::integer > 5 then 11 else 0 end and case when (details ->> 'level')::integer >= 5 then 26 else 0 end
            and (details -> 'levelScores' ->> 6)::integer between 0 and case when (details ->> 'level')::integer >= 6 then 24 else 0 end
            and score = (details -> 'levelScores' ->> 0)::integer + (details -> 'levelScores' ->> 1)::integer
                + (details -> 'levelScores' ->> 2)::integer + (details -> 'levelScores' ->> 3)::integer
                + (details -> 'levelScores' ->> 4)::integer + (details -> 'levelScores' ->> 5)::integer
                + (details -> 'levelScores' ->> 6)::integer
            and (details -> 'levelScores' ->> (details ->> 'level')::integer)::integer <= floor(
                (duration_ms - (array[0,30,60,90,120,148,176])[(details ->> 'level')::integer + 1] * 1000 + 50) / 1050.0)
            and (
                (reason = 'complete' and mistakes = 0 and (details ->> 'level')::integer = 6
                    and (details ->> 'completed')::integer = 7
                    and (details -> 'levelScores' ->> 6)::integer >= 12 and duration_ms >= 201900)
                or (
                    (details ->> 'completed')::integer = (details ->> 'level')::integer
                    and (
                        (reason = 'time' and mistakes = 0
                            and duration_ms >= (array[30,60,90,120,148,176,202])[(details ->> 'level')::integer + 1] * 1000 - 100
                            and (details -> 'levelScores' ->> (details ->> 'level')::integer)::integer < (array[5,5,6,8,9,11,12])[(details ->> 'level')::integer + 1])
                        or (reason = 'caught' and mistakes = 1
                            and duration_ms >= (array[0,30,60,90,120,148,176])[(details ->> 'level')::integer + 1] * 1000 + 3000)
                    )
                )
            )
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
        previous_rule, harder_rule
    );
end;
$migration$;
