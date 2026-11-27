# Vahele jäid! Campaign

Seven locations share the existing character, bottle and drinking animation.
Each level runs for its entire timer, even after reaching the minimum target.
Every extra virtual shot adds one point. At zero, only that level's shots count
toward its advancement target; surplus never carries over. Release on a warning;
being caught can still end the campaign after meeting the target. Missing a
target at zero ends the campaign too. Transitions and pauses do not consume time.
Restart returns to level one.

Each loss plays a short cartoon reaction before the result panel. Distant
characters stand or approach along setting-specific paths, then deliver two
quick hits with brief camera jolts and synthesized impact sounds. In Autos,
she reacts from her seat. The score and gameplay timer freeze at the loss;
the animation never adds points or duration. Reduced-motion mode skips the
approach and shake. Leaving or restarting cancels and resets the animation.
This presentation-only feature requires no database change.

| Location | Target | Time |
| --- | --- | --- |
| Elutuba: seated on the original sofa | 10 | 30 s |
| Koristuspäev: vacuuming a separate bedroom | 13 | 36 s |
| Köök: dishes | 15 | 40 s |
| Aed: yard work | 18 | 44 s |
| Autos: passenger seat | 20 | 48 s |
| Toidupood: groceries | 23 | 54 s |
| Ema sünnipäev | 25 | 60 s |

Early warnings are longer; later safe windows and warnings shorten. All shots
are virtual game actions. Total score is the number of completed shots across
all levels, not capped at the 124-shot minimum. Timers grow with the targets so
the later quotas remain achievable while reacting to glances.
Nicknames and the existing sneaky
leaderboard are retained; old scores remain visible. The server stores campaign
version 5, level, completed levels, avoided glances and seven per-level scores in
the existing `details` column. A completed campaign takes 312 active seconds.
Older submissions retain their original six- or seven-level validation rules.

Each completed shot adds a small alternating camera nudge and slightly increases
the slow left-right sway. The motion is bounded below one degree of tilt, does
not affect the HUD, freezes with game time, resets on restart, and is disabled
for reduced motion and during loss cinematics. It is only a playful visual effect.

## Supabase Update: User Applies

The existing database rule only accepts the old 45-second round. With your
explicit permission, `20261127080000_enable_sneaky_campaign.sql` and then
`20261127090000_enable_timed_sneaky_scores.sql` were generated for review only.
The separately approved `20261127100000_enable_seven_sneaky_levels.sql` adds
version 3 for the separate seated and vacuuming levels. The separately approved
`20261127110000_increase_sneaky_difficulty.sql` adds version 4 with higher targets.
The separately approved `20261127120000_expand_sneaky_shot_targets.sql` adds
version 5 for the 10-to-25 progression and longer timers.
None has been applied
by Codex. Prior migrations remain unchanged. These change only the score-rule
constraint, preserving data, historical rules, permissions and RLS.

Review the migration, verify your linked Supabase project, then run yourself:

```sh
npm run db:history
npm run db:plan
```

After checking that only the expected unapplied campaign migrations are pending:

```sh
npm run db:migrate
npm run db:history
```

Apply before deploying the campaign; otherwise new campaign scores will be
rejected by the old database constraint. Local unnamed play works without a
database. No install, build, startup or test command applies schema changes.

## Verification

`npm run test:sneaky` tests quotas, seven-level progression, reaction-time
feasibility, caught/timeout, pause/restart, distinct finite scenery, two-hit
timing, camera-shake bounds, approach clearance and rig reset.
`npm run test:api` tests campaign results and legacy submissions using an
in-memory store. `npm run test:db-schema` only inspects SQL text; it never
executes migrations or connects to Supabase.
