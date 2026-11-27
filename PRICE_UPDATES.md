# Automatic Price Updates

## One-Time Supabase Update

The price migration was generated with your specific permission. It has **not
been applied**. No database connection, login, remote preview or schema change
was performed by Codex. Builds and startup never apply migrations.

In a second terminal in the project directory, using the project you already
linked for scores, run these yourself:

```sh
npm run db:history
npm run db:plan
```

Verify the target matches the Supabase project in your app's `DATABASE_URL`.
With both game migrations already applied, only this should be pending:

```text
20261127030000_create_price_snapshots.sql
```

Review [the SQL](supabase/migrations/20261127030000_create_price_snapshots.sql).
It creates only `public.price_snapshots`; no game-score data is changed.
It enables RLS, revokes browser/Data API privileges and grants only the private
`postgres` connection select/insert/update access. No seed data is inserted.

When satisfied with the target and SQL, apply and verify yourself:

```sh
npm run db:migrate
npm run db:history
```

Do not reset, repair migration history or manually duplicate the SQL in the
SQL Editor if the CLI reports a conflict; share the non-secret error instead.

## Netlify

Deploy the updated code on the existing site. Keep the current `.next` publish
directory and explicit Next.js adapter. The `netlify/functions` directory adds
the native scheduled function `refresh-prices` and event function
`deploy-succeeded`, alongside the Next.js API.
No additional secret or public scraping endpoint is needed. The existing
private `DATABASE_URL` must be available in the **Functions** environment scope.

In Netlify's Functions page, confirm `refresh-prices` has a **Scheduled** badge.
Only the published production deployment runs automatically, not previews,
branch deploys, `next dev`, install, build or tests.

## Schedule And First Update

Shop requests start at **06:00, 12:00 and 17:00 Europe/Tallinn**. Netlify uses
UTC cron, so the function probes both seasonal offsets and returns immediately
outside the correct local hour. This yields three actual refreshes daily,
including clock-change days; the other cron invocations do not access the DB
or shops. No manual summer/winter setting change is needed.

After every successful production deploy, `deploy-succeeded` immediately
attempts a refresh regardless of the local hour. Netlify verifies event
signatures before invoking it; there is no public force-refresh API.
Preview and branch deploy events are skipped. No new variables or migration
are needed if scheduled refreshes already work.

The deployment refresh uses the same database lease but does not modify
`last_slot`, so it neither consumes nor resets scheduled refreshes. If another
refresh is already running, it logs `already-claimed` and lets that run finish.
Inspect **Functions > deploy-succeeded** for its separate logs: `ok`, `partial`,
`failed`, or `already-claimed`. A scraper failure does not roll back the deploy;
previous prices and their observation dates remain available.

The first snapshot can therefore appear shortly after deployment, once the
table exists and scraping succeeds. Until then the JSON backup is Varuhinnad.
Netlify's **Run now** is useful for testing during one of the target local
hours. Outside those hours it deliberately logs `not-due`; repeating an
already completed slot logs `already-claimed` without making shop requests.

## Reads, Failures And Limits

- `GET /api/prices` reads Supabase only; it never scrapes. Responses use no-store.
- Open pages recheck every five minutes and on returning to a visible tab.
- The job checks all 18 configured vodka/chaser links across Coop, Rimi and Selver.
- A per-slot database lease prevents overlapping refreshes, duplicate runs and
  late responses overwriting a newer run. A crashed lease expires after 60 seconds.
- The singleton table stores the current snapshot, not unbounded history.
- Requests use at most three concurrent downloads per shop, eight-second
  request limits, a 19-second scrape deadline and bounded HTML bodies to fit
  Netlify's 30-second scheduled execution limit. This is best effort, not an
  exact completion-time guarantee.
- Failed products retain their last valid price, offer and observation date.
  Changed URLs do not inherit another product's price. A total outage does not
  replace the snapshot or pretend the prices were checked successfully.
- `status` is `running`, `ok`, `partial` or `failed`. `attempted_at`, `finished_at`
  and `last_slot` support checks in Supabase Table Editor. The function logs
  success/failure counts without logging database credentials.
- If Supabase is unavailable, the API serves the checked-in JSON backup. An
  already open calculator retains its newer loaded prices rather than accepting
  an older backup. Offers still respect their existing expiry/staleness rules.
- No bot challenges or access controls are bypassed. Shop page changes or
  blocking can require parser maintenance. Check retailer terms before launch.

After a successful slot, inspect `/api/prices` on your domain. `source` should
be `database`; successful product `checkedAt` fields should show that run.
Normal scheduled updates need neither a commit nor a redeploy.

`npm run scrape:prices` remains a manual JSON-backup tool, not a Supabase updater.
`npm run test:prices` uses fixtures and an in-memory store; it does not read
`.env.local`, scrape live shops or connect to Supabase.

References: [Netlify event functions](https://docs.netlify.com/build/functions/trigger-on-events/),
[Netlify scheduled functions](https://docs.netlify.com/build/functions/scheduled-functions/),
[function execution limits](https://docs.netlify.com/build/functions/configuration/).
