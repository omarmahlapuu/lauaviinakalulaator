# Endless Taara

Every five successfully recycled chasers advances a level. Saved vodka earns
15 points but does not count toward that target. Three mistakes end the run.
Lives carry between levels; there is no final level or gameplay time limit.

Every successful throw shifts the bin smoothly to a new alternating left/right
position, and retreats it by 0.18 units until the far limit. It still changes
side after each success at that limit. Levels 1-2 hold position while aiming;
level 3 adds a gentle continuous sideways drift.
Later levels increase its amplitude and frequency gradually, approaching
safe bounds rather than moving outside the court or becoming instant jumps.
Directions, pauses, physical collisions and the short predictor use the same
kinematic Cannon body motion. Reduced-motion mode removes decorative pulses,
but keeps the moving target because it is part of the game rules.

The queue stores four items, and the visible saved collection stops at three
bottles. Counters continue increasing without adding more meshes or queue
entries. Current level and five-item progress replace the old 12-item goal.
Scores still use the existing Taara leaderboard and best-per-player rules.
Historical 15-item submissions remain valid; new runs send `rules: 2`.

## Database Before Deployment

With your explicit permission, one migration was generated for review only:
`supabase/migrations/20261127130000_enable_endless_tara.sql`.
Codex has not applied it or connected to Supabase. Earlier migrations are unchanged.

It preserves the previous game-rule constraint and adds the endless Taara rule.
Score/duration bounds expand only for version-2 Taara results; existing games
and historical limits are unchanged. No rows, columns, indexes, grants or RLS
policies are changed. The API keeps integer/queue/score/time plausibility checks.
Taara tickets and active-duration validation allow up to seven days, instead
of expiring a legitimate endless run after 30 minutes. A generous million-item
validation bound also prevents integer overflow. These are server safeguards,
not level limits. Scores save when three mistakes end the run, not on every level.

Review the SQL, then run these yourself in the already-linked project:

```sh
npm run db:history
npm run db:plan
```

Check that the project is correct and only the expected migration is pending.
Then apply and verify yourself:

```sh
npm run db:migrate
npm run db:history
```

Only deploy the new frontend/API after this migration succeeds. Until then,
unnamed local play works, but new online results will fail the old constraint.
No install, build, application startup or test command applies schema changes.

## Verification

`npm run test:tara` exercises real throws, bank shots, many levels, a bounded
queue/mesh count, moving-bin entry checks, pause and restart, and predictor
agreement with future physics. `npm run test:api` checks long-run totals,
ticket lifetimes and legacy compatibility. `npm run test:db-schema` only
reads the SQL text; it does not execute it or connect to a database.
