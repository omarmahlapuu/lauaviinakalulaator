-- Generated with explicit permission for review only. Do not apply automatically.
-- Preserve historical rules and accept full-timer campaign v2 with per-level scores.
alter table public.game_scores
    drop constraint game_scores_game_rules,
    add constraint game_scores_game_rules check (coalesce(
        case when game_id = 'sneaky' and details -> 'campaign' = '2'::jsonb then
            best_combo = 0
            and details - 'campaign' - 'level' - 'completed' - 'dodges' - 'levelScores' = '{}'::jsonb
            and jsonb_typeof(details -> 'level') = 'number'
            and jsonb_typeof(details -> 'completed') = 'number'
            and jsonb_typeof(details -> 'dodges') = 'number'
            and jsonb_typeof(details -> 'levelScores') = 'array'
            and jsonb_array_length(details -> 'levelScores') = 6
            and not jsonb_path_exists(details, '$.levelScores[*] ? (@.type() != "number")')
            and (details ->> 'level')::integer between 0 and 5
            and (details ->> 'dodges')::integer between 0 and duration_ms / 2500
            and duration_ms <= (array[30,60,90,118,146,172])[(details ->> 'level')::integer + 1] * 1000 + 100
            and (details -> 'levelScores' ->> 0)::integer between case when (details ->> 'level')::integer > 0 then 3 else 0 end and 28
            and (details -> 'levelScores' ->> 1)::integer between case when (details ->> 'level')::integer > 1 then 4 else 0 end and case when (details ->> 'level')::integer >= 1 then 28 else 0 end
            and (details -> 'levelScores' ->> 2)::integer between case when (details ->> 'level')::integer > 2 then 5 else 0 end and case when (details ->> 'level')::integer >= 2 then 28 else 0 end
            and (details -> 'levelScores' ->> 3)::integer between case when (details ->> 'level')::integer > 3 then 6 else 0 end and case when (details ->> 'level')::integer >= 3 then 26 else 0 end
            and (details -> 'levelScores' ->> 4)::integer between case when (details ->> 'level')::integer > 4 then 7 else 0 end and case when (details ->> 'level')::integer >= 4 then 26 else 0 end
            and (details -> 'levelScores' ->> 5)::integer between 0 and case when (details ->> 'level')::integer >= 5 then 24 else 0 end
            and score = (details -> 'levelScores' ->> 0)::integer + (details -> 'levelScores' ->> 1)::integer
                + (details -> 'levelScores' ->> 2)::integer + (details -> 'levelScores' ->> 3)::integer
                + (details -> 'levelScores' ->> 4)::integer + (details -> 'levelScores' ->> 5)::integer
            and (details -> 'levelScores' ->> (details ->> 'level')::integer)::integer <= floor(
                (duration_ms - (array[0,30,60,90,118,146])[(details ->> 'level')::integer + 1] * 1000 + 50) / 1050.0)
            and (
                (reason = 'complete' and mistakes = 0 and (details ->> 'level')::integer = 5
                    and (details ->> 'completed')::integer = 6
                    and (details -> 'levelScores' ->> 5)::integer >= 8 and duration_ms >= 171900)
                or (
                    (details ->> 'completed')::integer = (details ->> 'level')::integer
                    and (
                        (reason = 'time' and mistakes = 0
                            and duration_ms >= (array[30,60,90,118,146,172])[(details ->> 'level')::integer + 1] * 1000 - 100
                            and (details -> 'levelScores' ->> (details ->> 'level')::integer)::integer < (array[3,4,5,6,7,8])[(details ->> 'level')::integer + 1])
                        or (reason = 'caught' and mistakes = 1
                            and duration_ms >= (array[0,30,60,90,118,146])[(details ->> 'level')::integer + 1] * 1000 + 3000)
                    )
                )
            )
        else case game_id
            when 'ninja' then
                score % 5 = 0 and best_combo <= score / 10
                and ((score = 0) = (best_combo = 0))
                and duration_ms <= 45100 and details = '{}'::jsonb
                and ((reason = 'time' and duration_ms >= 44900 and mistakes < 3)
                    or (reason = 'mistakes' and mistakes = 3))
            when 'sneaky' then
                case when details ? 'campaign' then
                    details -> 'campaign' = '1'::jsonb
                    and best_combo = 0 and score between 0 and 33
                    and score <= floor((duration_ms + 50) / 1050.0)
                    and details - 'campaign' - 'level' - 'completed' - 'dodges' = '{}'::jsonb
                    and jsonb_typeof(details -> 'level') = 'number'
                    and jsonb_typeof(details -> 'completed') = 'number'
                    and jsonb_typeof(details -> 'dodges') = 'number'
                    and (details ->> 'level')::integer between 0 and 5
                    and (details ->> 'dodges')::integer between 0 and duration_ms / 2500
                    and duration_ms <= (array[30,60,90,118,146,172])[(details ->> 'level')::integer + 1] * 1000 + 100
                    and (
                        (reason = 'complete' and mistakes = 0 and score = 33
                            and (details ->> 'level')::integer = 5 and (details ->> 'completed')::integer = 6)
                        or (
                            (details ->> 'completed')::integer = (details ->> 'level')::integer
                            and score - (array[0,3,7,12,18,25])[(details ->> 'level')::integer + 1]
                                between 0 and (array[3,4,5,6,7,8])[(details ->> 'level')::integer + 1] - 1
                            and (
                                (reason = 'time' and mistakes = 0 and duration_ms >=
                                    (array[0,3,7,12,18,25])[(details ->> 'level')::integer + 1] * 1050
                                    + (array[30,30,30,28,28,26])[(details ->> 'level')::integer + 1] * 1000 - 100)
                                or (reason = 'caught' and mistakes = 1 and duration_ms >=
                                    (array[0,3,7,12,18,25])[(details ->> 'level')::integer + 1] * 1050 + 3000)
                            )
                        )
                    )
                else
                    score <= 42 and best_combo = 0 and duration_ms <= 45100
                    and score <= floor((duration_ms + 50) / 1050.0)
                    and details - 'dodges' = '{}'::jsonb
                    and jsonb_typeof(details -> 'dodges') = 'number'
                    and (details ->> 'dodges')::integer between 0 and duration_ms / 2900
                    and ((reason = 'time' and duration_ms >= 44900 and mistakes = 0)
                        or (reason = 'caught' and duration_ms >= 3000 and mistakes = 1))
                end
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
        end end, false));
