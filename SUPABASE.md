# Supabase Setup: User-Run Migration

The migration files have **not been applied by Codex**. No Supabase login,
link, remote preview, SQL execution or database connection was performed by
Codex. Schema review and application remain your action.
`npm install`, `npm run dev`, `npm run build` and tests never run migrations.

This setup enables separate online leaderboards for **Ara puutu laudurit!**,
**Taara Kuningas**, and **Vahele jaid!**. All three share a remembered nickname
and browser identity, but keep independent rankings and local records.
No email accounts, Supabase Auth users or extra tables are needed for this MVP.

## 1. Open a second terminal

Keep the existing Next.js server running. In a second terminal, open this project:

```sh
cd /Users/omarmahlapuu/Desktop/Projects/Omar/lauaviinakalulaator
```

The commands below fetch the pinned Supabase CLI 3.4.0 with `npx` when needed.
No global install, Docker, `supabase start`, or extra `supabase init` is needed
for this hosted-project migration; the config and migration already exist.
The `--yes` in the npm scripts only permits installing that CLI package. It is
not a blanket confirmation to apply database changes.

## 2. Sign in

```sh
npm run db:login
```

Complete the Supabase browser login requested by the CLI. Do not put access
tokens or passwords into chat, screenshots, source files or shell arguments.

## 3. Link the correct Supabase project

Find your project's **Reference ID** in its dashboard settings, or in the
dashboard URL after `/project/`. It is the project reference, not the project
display name, database password or connection string. Replace the placeholder:

```sh
npm run db:link -- --project-ref YOUR_PROJECT_REF
```

Enter the database password privately if prompted. The CLI's project link is
separate from `.env.local`: the CLI does not select its target using the app's
`DATABASE_URL`. Make sure both refer to the **same project**. Local link metadata
under `supabase/.temp/` is ignored by Git.

## 4. Review the pending migration

```sh
npm run db:history
npm run db:plan
```

Confirm the printed remote target is the intended Supabase project. On a new
project, these migrations should be pending in order:

```text
20261127010000_create_game_scores.sql
20261127020000_enable_all_game_scores.sql
20261127030000_create_price_snapshots.sql
```

`db:plan` uses the CLI's `--dry-run`; it previews without applying migrations.
Read [the initial SQL](supabase/migrations/20261127010000_create_game_scores.sql)
and [the all-games SQL](supabase/migrations/20261127020000_enable_all_game_scores.sql),
plus [the price SQL](supabase/migrations/20261127030000_create_price_snapshots.sql)
before proceeding. If both game migrations are already applied, only the third
should be pending. The first creates `public.game_scores`, enables RLS, and
removes Data API role privileges. The second adds `game_id` and game-specific
`details`, updates validation and adds game-scoped leaderboard indexes.
Existing scores remain in the `ninja` category; the table is not replaced.
The third creates a separate server-only `price_snapshots` table for automatic
shop-price updates; see [PRICE_UPDATES.md](PRICE_UPDATES.md).
No data is seeded or deleted. No other application tables are modified.
Supabase CLI manages its own migration history when you apply migrations.

If the remote history contains unfamiliar entries, or an existing `game_scores`
table is not tracked by the initial migration, stop and share the non-secret error. Do not use reset, repair,
`--include-all`, or table-dropping workarounds. Existing schema must be reviewed
instead of silently overwritten.

## 5. Apply it yourself

**This command changes your linked, hosted Supabase database.** Run it only
after checking the project and migration list above:

```sh
npm run db:migrate
```

If the CLI asks for confirmation, confirm only the expected migration. When
finished, check the history again:

```sh
npm run db:history
```

All three versions should appear in LOCAL and REMOTE. Running
`npm run db:plan` again should show no pending migrations. Do not run the SQL
manually in the SQL Editor as well; that would bypass the CLI's history.

## 6. Check the local app

Your existing `.env.local` should contain private `DATABASE_URL`, `GAME_SECRET`
(at least 32 characters), and `APP_ORIGINS=http://localhost:3000`. Keep
`API_ORIGIN` unset when the app runs its own API. Restart your existing server
only if environment values changed; do not start a second dev server.

Refresh [the slicing leaderboard](http://localhost:3000/api/leaderboard?game=ninja&period=all),
[sneaky leaderboard](http://localhost:3000/api/leaderboard?game=sneaky&period=all),
and [taara leaderboard](http://localhost:3000/api/leaderboard?game=tara&period=all).
On a fresh database it should return:

```json
{"entries":[]}
```

Then open Minimangud, enter a nickname and finish a round in each game.
The nickname carries between games. Look for `Tulemus salvestatud.` and open
each game's Edetabel. In Supabase Table Editor you should see rows with
`game_id` values `ninja`, `sneaky` and `tara` in `public.game_scores`.
Vahele jaid! ranks by virtual sips; the other games rank by points.
Today, week and all-time rankings are separate for each game. The table is locked
down from browser Data API roles by design; do not add public policies to fix
an API error. Our server uses the private `postgres` pooler connection.

## 7. Keep Netlify and your existing domain

Keep the same Netlify site and domain. Configure Next.js, build command
`npm run build`, publish directory `.next`, and Node 22. Add these private
environment variables in the Netlify dashboard with Functions/runtime scope:

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Your Supabase transaction-pooler URI, port 6543. |
| `GAME_SECRET` | Your stable random secret, at least 32 characters. |
| `APP_ORIGINS` | Your exact HTTPS domain origin; comma-separate other trusted origins. No trailing slash. |

Do not prefix them with `NEXT_PUBLIC_`. Leave `API_ORIGIN` unset. Redeploy the
same Netlify site after saving these variables. Your Next.js API runs on
Netlify too, so no Vercel project or DNS change is necessary. Database migrations
are a separate, user-run step, not a Netlify build hook.

## Troubleshooting

- Missing CLI login or project: repeat login/link for the intended account and project.
- Database password/authentication failure: verify the password privately, and resume the project if Supabase has paused it.
- `relation game_scores does not exist`: check that CLI history and `.env.local` point to the same project, and that the migration finished.
- Missing `game_id` or `details` column: review and apply the pending all-games migration, then retry. The app will not change the schema for you.
- `GAME_SECRET`/configuration error: replace placeholders, use a secret at least 32 characters, then restart the existing dev server.
- Forbidden request: `APP_ORIGINS` must exactly match the browser origin, including scheme and port.
- TLS/connection failure: use the actual Supabase pooler URI, not the project website URL; encode password characters in the URI. Do not disable TLS verification as a workaround.
- Existing table or mismatched migration history: stop and ask for review; do not reset the database.

Official references: [Supabase migration workflow](https://supabase.com/docs/guides/local-development/database-migrations),
[CLI db push and dry-run](https://supabase.com/docs/reference/cli/supabase-db-push),
[CLI v3 remote-target flags](https://supabase.com/docs/guides/local-development/cli/migrating-to-v3).
