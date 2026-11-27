# Endless Slicing Levels

The slicing game keeps its GLB models, swipe/combo scoring, spray and break
sounds. It no longer ends after 45 seconds. Three mistakes end the run;
points, best combo and remaining lives carry between levels.

- Level 1: four two-target waves, no vodka.
- Level 2: vodka can appear at one edge, at most one per wave.
- Level 4: up to three targets; hazards can appear between chasers.
- Level 8: up to four targets on wider arenas. Narrow phones use smaller groups.
- Later levels: more frequent waves and slightly faster flights, approaching
  bounded limits instead of becoming impossible speed or off-screen groups.
- Each level has four to eight waves. After the last wave, existing bottles
  must be cut or fall before the two-second break starts. No new targets appear
  during that break, and pause/hidden-tab behavior freezes its countdown.

The HUD shows current level and wave progress. The level-transition banner
appears only with no active drinks on screen. Combos reset between levels;
the best combo and total score remain. The existing leaderboard category and
browser record key are unchanged.

## Review-Only Migration

With your explicit permission, Codex generated only:
`supabase/migrations/20261127140000_enable_endless_ninja.sql`.
It has not been applied by Codex. Earlier migrations are unchanged.

The new constraint accepts `rules: 2` slicing results with consistent level,
wave, launched-target and cut counters, score/combo bounds and elapsed-time
checks. It retains the previous constraint expressions, including all
historical slicing scores, sneaky campaigns and endless Taara rules.
Score/duration limits expand only for version-2 slicing. No rows, columns,
indexes, grants or RLS policies change. Tests only inspect the SQL text.

Endless slicing tickets last up to seven days, like endless Taara tickets;
Sneaky tickets still use 30 minutes. The API has generous seven-day,
100,000-level and four-million-target safety bounds, not a gameplay timer.
Validation is a plausibility check, not authoritative replay verification.
One named run saves when its third mistake ends play, not at each level.

Review the SQL and your linked project, then run these yourself:

```sh
npm run db:history
npm run db:plan
```

Confirm the correct Supabase target and the expected pending migration, then:

```sh
npm run db:migrate
npm run db:history
```

Deploy only after this succeeds. Unnamed local play works without the update;
new named results fail the old constraint until it is applied. No startup,
install, build or test command applies schema changes or runs this migration.

## Checks

`npm run test:game` exercises endless progression, wave formations and hazard
bounds, narrow screens, pauses, reset and scoring. `npm run test:api` verifies
real long-run results, old-result compatibility and ticket lifetimes using
in-memory fixtures. No database connections are used by these tests.
