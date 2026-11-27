# Deployment: Laua Viina Kalkulaator

## Pick a hosting layout

**Your setup: Netlify (existing website, domain and Next.js API) and Supabase (PostgreSQL).** Keep the same Netlify project and domain. No Vercel project or DNS change is required.

**Your split option also works:** Netlify website -> same-origin `/api` proxy -> Vercel API -> Supabase. Both hosts build this repository. It is intentionally not a separate frontend codebase or a static export; Netlify uses its Next.js adapter. Vercel also deploys the website, though visitors use Netlify. This duplicates builds, so only split if you specifically need both hosts.

Free-tier facts checked 27 November 2026:

- [Vercel Hobby](https://vercel.com/docs/plans/hobby) is personal/non-commercial only. A vodka brand's promotional site may not qualify. Use an appropriate paid plan or confirm eligibility with Vercel before launch. A free Netlify frontend does not remove this restriction from a Vercel backend.
- [Supabase Free](https://supabase.com/pricing) includes a 500 MB database; free projects pause after a week of inactivity. Resume a paused project in its dashboard. Free is not an uptime or backup guarantee.
- [Netlify Free](https://www.netlify.com/pricing/) has a 300-credit monthly limit. Builds, traffic and compute consume credits; a site can pause when the allowance is exhausted. Our GLB files and soundtrack count toward traffic.

So a small personal demo can fit free allowances, but a public commercial launch cannot be promised to cost nothing. Netlify + Supabase without Vercel is another two-service option; review both providers' terms for your use.

## 1. Apply the generated database migration

Create a Supabase project, choose a nearby EU region, and store its database password securely. Follow [SUPABASE.md](SUPABASE.md) to log in, link your project, preview the generated migration and apply it yourself. You do not need to create tables manually.

The generated [initial migration](supabase/migrations/20261127010000_create_game_scores.sql) creates `public.game_scores`, validation constraints and two leaderboard indexes. RLS is enabled and Data API roles have no privileges. Only the private server connection accesses scores. No Supabase Auth users, foreign-key tables, triggers, extensions or seed data are needed.

The [all-games migration](supabase/migrations/20261127020000_enable_all_game_scores.sql) extends that table with game categories and result details, preserving old slicing scores as `ninja`. Apply it after the initial migration; if the initial migration is already tracked remotely, only the second should be pending. All three games then support separate online rankings.

Nothing was applied or connected by the agent. Install, dev, build and tests still **never** apply schema changes. Schema review and application are user-run steps, not deployment hooks.

In Supabase, open **Connect -> Transaction pooler** and copy the PostgreSQL connection URI (port `6543`). Replace its password placeholder; URL-encode special password characters. Use the actual pooler host/project username shown, not a guessed hostname. The server uses TLS, one connection per instance and `prepare: false`, compatible with [Supabase transaction pooling](https://supabase.com/docs/guides/database/connecting-to-postgres).

## 2. Push the repository

Push to a private or public GitHub repository. Commit `package-lock.json`, `public/` and all application files. Never commit `.env.local`, credentials or database exports. Deploying after the first setup is automatic on pushes to the connected production branch.

Node.js 22 or newer is required. Local commands:

```sh
npm ci
npm run dev
```

The app opens at `http://localhost:3000`. For online scores locally, create `.env.local` using `.env.example` and supply your own values. Nothing in install, dev, build or tests applies a migration. Missing configuration leaves the calculator and local game playable.

## 3. Recommended: Your existing Netlify site + Supabase

1. Keep your existing Netlify site and its domain. Connect the repository if not already connected. Use the Next.js preset, Node 22, build command `npm run build` and publish directory `.next`, as specified in `netlify.toml`. Do not use the old Vite `dist` output.

The repository explicitly enables `@netlify/plugin-nextjs` in `netlify.toml`
and pins the dependency in `package-lock.json`. This existing site was migrated
from Vite and did not run the automatically detected Next.js adapter. The raw
`.next` directory is not a standalone static website. Check that the deploy log
actually runs the adapter and packages the route handler, rather than merely
running `next build` and uploading `.next`. Do not add an SPA `index.html`
rewrite or use static export: the leaderboard needs server-side API routes.

2. Add private server environment variables in Netlify's dashboard, including Functions/runtime scope:

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Supabase transaction pooler URI from step 1. |
| `GAME_SECRET` | A random secret of at least 32 characters. Generate locally with `openssl rand -hex 32`. Keep stable between deployments. |
| `APP_ORIGINS` | Your exact existing HTTPS domain origin. Comma-separate other trusted origins. No paths or trailing slashes. |

3. Leave `API_ORIGIN` **unset**. Netlify runs the Next.js API locally in its functions; the browser continues to use your existing domain. Do not prefix secrets with `NEXT_PUBLIC_`.
4. Redeploy the same Netlify site. No domain migration or DNS change is necessary. Production branch pushes deploy the website/API, but do not apply database migrations. Allow specific preview origins only when needed; use separate Supabase projects/secrets for isolated preview testing.

No Supabase client URL, anon key or authentication provider is needed. For
automatic prices, review/apply the additional price-snapshot migration using
[PRICE_UPDATES.md](PRICE_UPDATES.md). The native Netlify function then refreshes
prices at 06:00, 12:00 and 17:00 Europe/Tallinn without redeploying the website.
It uses the same private `DATABASE_URL`; include Functions scope for that variable.

## 4. Optional: Netlify frontend + Vercel backend

1. This optional split is not required for your existing domain. Create a Vercel project from the same repository with its Next.js preset. Put `DATABASE_URL`, `GAME_SECRET` and the Netlify frontend origins in `APP_ORIGINS` on Vercel. Leave `API_ORIGIN` unset on Vercel.
2. Import the same repository into Netlify. Its [Next.js adapter](https://docs.netlify.com/build/frameworks/framework-setup-guides/nextjs/overview/) is auto-detected. The included `netlify.toml` sets `npm run build`, `.next`, and Node 22. Do not select Vite or use `dist`/`out`.
3. On **Netlify only**, add `API_ORIGIN=https://your-project.vercel.app` as a build environment variable. No trailing slash. Do not add this variable on Vercel or point it at Netlify; that would create a proxy loop.
4. In **Vercel**, set `APP_ORIGINS=https://your-site.netlify.app` (and any custom frontend domain), then redeploy Vercel. Netlify does not need `DATABASE_URL` or `GAME_SECRET` in this split setup.
5. Deploy Netlify. `next.config.mjs` forwards `/api/*` before local API routes to Vercel. The browser still calls Netlify `/api`, so the anonymous HttpOnly cookie stays first-party. No browser CORS configuration or public API key is needed. Original browser Origin is validated by Vercel.
6. Connect both projects to the same production Git branch. A push triggers both builds. Backend/client contract changes should remain backward-compatible because the two deploys are not atomic.

Vercel Deployment Protection must allow public production API requests; a login-protected API deployment cannot serve a public Netlify site. Preview protection can remain enabled. If Netlify adapter support changes, test the proxy including `Set-Cookie` before making it your main domain.

**Netlify-only alternative:** leave `API_ORIGIN` unset and put all three backend variables on Netlify instead. Its Next.js functions run the same API. No Vercel project is needed.

## 5. Verify before sharing

1. Open the site on desktop and phone. Confirm the calculator, 3D bottle, soundtrack and shot animation still work.
2. Open Minimängud. Enter a nickname, finish a round in each of the three games, and look for `Tulemus salvestatud.` The nickname carries between games. Failed saves offer a retry without duplicating the result.
3. Open each game's Edetabel. Check Täna / See nädal / Kõik ajad. Each browser identity gets its **best score per game and period**, top 20, with combo then earliest achieved result as tiebreakers. Vahele jäid! ranks virtual sips; the others rank points. Calendar boundaries use Europe/Tallinn; weeks start Monday.
4. Reload and confirm the nickname is remembered. Closing the game retains calculator choices. A blank nickname plays locally without publishing scores. The local record works even when the database is unavailable.
5. Confirm no database secrets appear in downloaded browser JavaScript. Try an unapproved Origin and check that submissions are rejected. On split hosting, inspect `/api/games` and confirm its response sets an HttpOnly, Secure, SameSite=Lax cookie through Netlify.

If online scores fail: check the table/column names, Supabase pause status, pooler password/URI, server environment variables and exact `APP_ORIGINS`, then redeploy after configuration changes. A missing table produces an unavailable leaderboard; the application never creates it for you.

## MVP limits and privacy

Nicknames are public, not passwords or reserved accounts. Two people can choose the same name. Clearing cookies or changing browser creates a new player identity; localStorage only remembers the display name and local record. No email, IP address or account is stored in the score table. Hosts may keep their own request logs. Before public launch, review your privacy/cookie notices, nickname moderation, retention and deletion process; no automatic retention cleanup is included.

Round tokens expire after 30 minutes. The API checks signatures, browser identity, timing and plausible scores, and the primary key prevents duplicate round submissions. It does not replay the physics server-side; a determined client can still fabricate a plausible score. Do not use this leaderboard for prizes without stronger server verification. Per-instance request throttling is best-effort, not a shared distributed limiter; configure hosting firewall/rate rules before a busy public launch. Anonymous-cookie resets can bypass per-player limits.

Prices are refreshed server-side on the published Netlify deployment, not per
visitor. The current snapshot is stored in Supabase, not in the function's
ephemeral filesystem. The checked-in JSON is a backup only. Review retailer
scraping permissions and terms; the code does not bypass access controls.
