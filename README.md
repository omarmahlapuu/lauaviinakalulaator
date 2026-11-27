# Laua Viina Kalkulaator

## Next.js And Leaderboard

The app uses Next.js App Router with a client-only Three.js experience, plus
server-side PostgreSQL API routes. Start with `npm ci` and `npm run dev`;
open http://localhost:3000. `npm run build` builds for production and
`npm start` serves the build. Node.js 22+ is required.

All three games support optional public nicknames, anonymous HttpOnly browser
identities, and separate top-20 leaderboards for today, this week, and all time.
The nickname is remembered across games. Each browser's best score per game
and period appears once; scores from different games never compete.
No nickname means local-only play; local records still work without a backend.
Nicknames are not accounts. Completed named rounds save automatically, with
a retry button if saving fails.

See [SUPABASE.md](SUPABASE.md) for the generated, user-run Supabase migration
and exact login/link/preview/apply commands. It has not been applied by Codex.
[DEPLOYMENT.md](DEPLOYMENT.md) keeps your existing Netlify site/domain and runs
its Next.js API alongside Supabase PostgreSQL. No automatic schema changes
run on install, startup, build or tests. Copy the settings in `.env.example`
into your own `.env.local`; keep all database credentials server-side.

`npm test` runs the existing geometry/animation/game/price tests and API tests
using an in-memory score repository, never a live database. Migration contract
tests only read SQL as text and never execute it. `npm run lint`
and `npm run typecheck` check the code. TypeScript tests use the `tsx` loader;
Vite is no longer part of the application or test toolchain.

`npm run test:sessions` is an opt-in browser regression for replay score saves
across all three games, duplicate result events, and retry. It uses the real
React session hook with mocked HTTP, never Supabase. It requires Playwright
and a browser; `PLAYWRIGHT_CHANNEL=chrome` selects an installed Chrome, and
`PLAYWRIGHT_MODULE` can point to an external Playwright module's absolute path.

## Bottle Model

The default bottle is `public/models/laua-viin.glb`, an optimized copy of the
supplied Laua Viin model with embedded textures. The original source file is
left untouched.

To regenerate the web copy from an original model:

```sh
npm run optimize:bottle -- /absolute/path/to/source.glb
```

The viewer supports Meshopt-compressed GLB and FBX. Bottle sizes use
volume-proportional scaling around a fixed base, rather than altering mesh
vertices repeatedly. The printed volume follows the selected size: the original
0.5 L artwork is preserved, while 0.7 L and 1 L are baked into the existing UV
atlas at runtime. The correction follows the curved mesh across UV islands and
cleans the old digit relief from the normal/roughness maps. Near and far vodka
crowds share the selected print. Textures are cached per size and disposed with
the scene; the source GLB and its mesh are not rewritten. The projection in
`src/three/bottleVolumeLabel.ts` is calibrated to this supplied model and needs
review if the bottle asset is replaced.
The model turns automatically in a frameless studio view with a spotlight and
contact shadow. It keeps its original speed facing forward, easing to five times faster
as the front label turns out of view. Reduced-motion preferences stop the animation.

The optimizer separates the supplied model's cap at its existing seam without
changing the embedded label UVs. Pressing VÕTUAEG! unscrews the cap,
pours into a filling shot glass, and screws the cap back on.
The scanned exterior has no hidden neck beneath its lid. A hollow glass neck,
rounded lip and helical threads are reconstructed inside the original cap and
stay attached to the bottle during pouring. The cap has an inset inner roof
and lining, rather than a disk sealing its bottom. The stream follows the
reconstructed mouth at every bottle size; the supplied GLB stays untouched.
The glass slides in, approaches the viewer for a drinking gesture, and is
thrown into a shatter of fading shards, with a synthesized glass-break sound
at impact. Shots never start automatically. The button briefly shakes after
ten seconds, then once per idle minute. Each finished/cancelled shot restarts
the one-minute wait. Reminders stop in hidden tabs and for reduced motion.
The button is unavailable while busy or in reduced motion.
The header counts virtual shots once the drinking gesture finishes, including
if the later shattering sequence is cancelled. Early cancellations do not count.
Every three shots since the last visual reset add 0.35px of viewport blur,
capped at 2.8px. Header controls stay sharp. Tõmba kaineks clears only the blur,
preserving the session's shot count; both reset on reload. This is a playful
visual simulation, not a measure of intoxication or a way to sober up.
The cap rests on the floor during a faster, wrist-driven pour with ballistic
splash droplets. The shot approaches the camera for a screen-filling sip.
The sequence lasts about twelve seconds, followed by idle rotation until the
next button press. Camera framing expands for the pour, including on mobile. Both
rotation and pouring stop for reduced motion; hidden tabs pause the sequence.
During a shot the scene expands to fill the viewport and the calculator fades
away. It animates back afterward without resetting selections. Escape or the
close button cancels a shot and returns early; background controls are inert
and scrolling is locked only during the takeover.
Replacement models without a `LauaViinCap` node retain idle rotation only.
Run `npm run test:bottle` for geometry, timing, and animation lifecycle tests.

The supplied Meshy glass is optimized as `public/models/shot-glass.glb` and uses
a refractive runtime material without baked opaque surface textures. The shot
glass uses 20% physical transmission and full alpha opacity, with a stronger
blue-gray body so it remains visible against the white studio. The fallback
uses the same material; the bottle neck and liquid have separate materials.
After the sip, a fast 0.6-second tumbling arc sends the glass behind the main
bottle to z=-4.8. Its floor shadow, shatter origin and forward-moving shards
follow the same landing point; the sip still approaches the viewer as before.
Regenerate it with `node scripts/optimize-shot-glass.mjs /path/to/original.glb`.
The original stays untouched; a procedural glass remains as a load-error fallback.

The bottle, calculator, and overview share a wide, three-column desktop layout.
Both sections stay visible and update together. Narrower layouts wrap into
rows and scroll naturally; the header links jump to Kalkulaator and Ülevaade.
The jump links are hidden whenever the complete layout fits without scrolling.
Small phones use a chaser dropdown.

The stationary background crowd follows the calculated cart: vodka count minus
the foreground bottle, plus the selected chaser count. Limpa, Arctic and Aura
multinektar use their supplied Meshy models. The 1L juice carton is shorter
than the 1.5L lemonade bottles. Nearby vodkas share the exact foreground geometry
and materials. The crowd starts six scene units behind the action; a separate
full-resolution background pass mixes in 15% soft focus without blurring the
foreground. Instanced meshes preserve the full quantity.
Placement uses expanding curved bands with deterministic spacing jitter and
small yaw variations, not identical straight columns. Increasing quantities
raises the camera by at most 4.2 scene units with only 2.5% extra pullback.
The lift is reduced during a shot so the foreground action remains prominent.
Only the nearest 24 copies use detailed meshes; distant rows use lower-detail
versions, without reducing the represented quantities. Add `--far` to the
optimizer command to regenerate the distant versions.
Regenerate these assets with `node scripts/optimize-crowd.mjs /path/to/source.glb limpa`,
`arctic`, `mahl`, or `vodka` for the original Laua Viin GLB. Source models stay untouched.

The shop picker compares all configured retailers at once using stacked kit
price bars (vodka, selected chaser quantity, and deposits). It marks all tied
cheapest kits and updates automatically with size/chaser changes. Unpriced
kits cannot be selected; no estimated-price chasers are offered.
The bottle-size chart shows the selected shop, not a blend of different shops.
Run `npm run test:shops` for kit comparison tests.

On arrival, the header, controls, totals, and charts reveal in a short staggered
sequence. Offscreen sections reveal once when scrolled into view; focused
controls reveal immediately. The bottle enters when its model is ready.
Reduced motion skips the entrances, and changing inputs never replays them.

## Mini-Games

The header's Minimängud button opens a game-selection menu with all three
games and their local records. Each game's back arrow returns to that menu;
the menu's back arrow or Escape returns to the calculator without resetting it.
The selection menu is also available directly at `/mang`.
The calculator's renderer pauses while hidden; its soundtrack
keeps playing. The game is sharp regardless of the calculator's blur setting,
and game actions never increment the virtual-shots counter.

### Taara Kuningas

Open `/mang/taara-kuningas` directly or choose it from Minimängud. Flick the
provided Limpa, Arctic and Aura models into a real open-topped 3D bin. Cannon-es
handles the bottles, gravity, bin walls, floor and spring-bumper collisions;
the game does not decide baskets from an aim percentage or a canned animation.
The first shot's default aim/power is a valid direct shot. Every five recycled
chasers advances one level. Every basket shifts the bin to a new left/right
position and retreats it by 0.18 units up to the far limit. Levels 1-2 hold
that position while aiming; level 3 introduces continuous sideways motion.
Later levels increase travel and speed within reachable walls. Alternating
positions continue even after the bin reaches the back limit.

The queue is endless, retaining only the current item and the next three.
Laua Viin occurs three times per 15 items, never in the first three slots.
A basket earns 10 points, multiplied by side-wall
bounces (2x for one, capped at 4x). Floor and bin-rim contacts do not earn
bank bonuses. Only a downward entry through the bin mouth can score.
Gently drag vodka to the marked storage pad and stop before releasing; its
border turns green when it is safe to release. Saving one earns 15 points.
The Laudur storage area is an open-lattice red shopping basket with folding
black handles, a front badge and space for the three displayed saved bottles.
Its rim turns green for safe placement; the drop zone and scoring are unchanged.
Throwing vodka, setting aside a chaser, or missing the bin costs a life.
Three mistakes end the run; there is no final level. The HUD shows current
level progress and the result includes the level reached.

Mouse/touch flicks include a short physics-based trajectory hint with a brief
post-bounce segment, not the full landing. The bin is a kinematic Cannon body;
its visible position, collisions and predictor share the same movement.
An analogue aim stick beside the launch point supports mouse/touch adjustment
of both direction and power, synchronized with the existing sliders. Both stick
axes are inverted: pulling left aims right, and pulling down increases power.
The sliders retain their normal directions. Releasing
it keeps the aim; Viska throws. Every bottle uses the same stick, sliders and
trajectory guide, including vodka. Throwing vodka costs a life and never scores;
Pane kõrvale safely places it in the shopping basket. The stick hides only when
aiming is unavailable. Arrow keys adjust it; Home resets aim.
Its placement reserves projected bounds for all drink models and aim angles,
and it has no native hover popup that could cover the bottle.
Keyboard players can use
the direction/power sliders and Viska / Pane kõrvale buttons. Touch cancellation,
focus loss, hidden tabs and resize cancel incomplete gestures; the latter three
pause the round until resumed. Pause freezes physics and placement transitions.
Both other games are accessible from the intro/result links. Scores use the
independent local key `lauaviin:tara:best`. Named rounds also save online in
the `tara` category; unnamed rounds need no database. See
[TARA_ENDLESS.md](TARA_ENDLESS.md) for the review-only database migration.
Run `npm run test:tara` for physics, endless queues, moving-bin scoring,
safe placement and record-storage tests.

### Vahele Jäid!

Open `/mang/vahele-jaid` directly for local testing, or use its game link.
Hold the red control with mouse/touch, or hold Space, to raise the actual
Laua Viin GLB and score virtual sips. Release to lower it before being watched.
A custom articulated Three.js character raises an eyebrow and gestures when
she catches you. The seven-level campaign visits Elutuba (seated on the sofa),
Koristuspäev (vacuuming a separate bedroom), kitchen (dishes), garden (yard work),
Autos (you are the passenger), grocery store and her mother's birthday. Meet
each quota before its timer ends: 10/30s, 13/36s, 15/40s, 18/44s, 20/48s, 23/54s
and 25/60s. Shots add a gently increasing, capped left-right POV wobble; reduced
motion disables it. Visual and optional synthesized audio warnings
get shorter in later levels; some are fake-outs. An already-raised bottle
takes time to put down.

Every level runs to the end of its timer: extra shots keep earning points after
the minimum target is met. Only that level's shots determine advancement.
Getting caught freezes the scene at MIS SA TEED?, even after meeting a target;
a missed quota at zero also ends the campaign. Completed levels pause at a
next-location screen. Finish all seven to win.
Pause, hidden tabs, window blur and viewport changes stop the round and clear
held input. Resume requires a fresh hold. Mouse capture, touch cancellation,
keyboard release and focus loss all release the control safely. Reduced motion
removes ambient movement and reaction zoom without hiding warning text.
The local best uses `lauaviin:sneaky:best` and needs no API or database.
Named rounds also save online in the `sneaky` category, ranked by virtual sips.
Apply the reviewed campaign constraint migrations yourself before deployment;
see [campaign setup](SNEAKY_CAMPAIGN.md). No migrations run automatically.
Run `npm run test:sneaky` for the state-machine,
character-pose and storage tests.

### Ära Puutu Laudurit!

The intro/result link opens the existing slicing game. Its eye icon returns
to Vahele jäid! between rounds. The Taara Kuningas link opens the recycling game.
All three games keep calculator selections intact.

Drag/swipe through Limpa, Arctic and Aura models; each starts at 10 points.
Additional cuts in the same swipe within 0.4 seconds earn 5 extra points per
combo level, capped at 30 points per target. Laua Viin is a hazard. Slicing it
or losing a chaser costs one of three lives; letting vodka fall is safe.
Levels continue until three mistakes, with four to eight waves each and a
two-second breather only after every target has resolved. Level 1 has no vodka;
level 2 introduces single edge hazards, and larger groups arrive from level 4.
Wave density and flight speed ramp gradually within bounded limits. Groups
adapt to the arena width rather than overlapping at narrow phone sizes.
Matter.js handles trajectories and swept collision queries. Three.js renders
the existing GLBs, clipped halves, liquid spray and a short blade trail.

Pause/resume, restart, separate game-sound mute, and keyboard target buttons
are provided. Escape pauses a running game, or closes a non-running game.
Hidden tabs and orientation/viewport changes pause play until resumed.
Reduced motion limits spray and removes decorative animation, not essential
game movement. Scores are stored locally under `lauaviin:ninja:best`; blocked
storage does not prevent playing. Models are released when the game closes.
Run `npm run test:game` for scoring, collisions, lives, timing and storage tests.
Online runs submit versioned level/wave/target counters while old 45-second
scores remain valid. Review [NINJA_LEVELS.md](NINJA_LEVELS.md) and apply the
new user-run migration before deploying endless slicing.

## Project And Privacy Pages

Interactive entry routes show an Estonian 18+ confirmation dialog before
mounting the calculator or any game. Confirmed/declined choices use
`sessionStorage` key `lauaviin:age-check`; no age, date of birth or confirmation
is sent to the API. A declined choice keeps the content blocked, including
after reload. If storage is unavailable, confirmation lasts for the current
page only. Escape/backdrop clicks do not dismiss the dialog and keyboard focus
stays inside it. About/privacy information remains accessible without entry.
This is self-declaration, not verified identity or legal clearance.

`/about` is a short server-rendered Estonian information page combining project
and privacy notes. `/privacy` redirects to its privacy section, preserving
existing links. It uses two columns on desktop and a single column on mobile,
with one calculator footer link and no contents menu or storage-key tables.
The calculator footer explicitly identifies the site as an unofficial personal
project, unaffiliated with Liviko. Each nickname form links to the privacy page
in a new tab and explains that names/results are public.

At the operator's request, no personal name or contact address is published.
The shortened privacy copy describes public scores and browser storage,
including the session-only age choice. It is not a completed GDPR compliance
notice. Operator/contact details, retention and the lawful basis still need
review. These pages do not settle alcohol-advertising or asset-permission issues.

`npm run test:info` checks the route/copy and existing data-handling contracts.

## Shop Prices

Add product links to `src/data/priceSources.json`. Both the scraper and the
React app read this configuration. Keys are bottle sizes in litres:
`"0.5"`, `"0.7"`, and `"1"`. Omit sizes without a product link.

Production prices are refreshed by the native Netlify `refresh-prices` scheduled
function at 06:00, 12:00 and 17:00 Europe/Tallinn, including daylight saving.
The `deploy-succeeded` event function also attempts a fresh scrape after every
successful production deploy, regardless of the time. Preview/branch deploys
are skipped. It uses the same database lease, preserves scheduled slots, and
keeps previous prices and observation dates for products that fail to refresh.
Check its separate Netlify function logs for the result (`ok`, `partial`,
`failed`, or `already-claimed` when another refresh is running).
They are stored in Supabase `public.price_snapshots`, then read through
`GET /api/prices`. Open calculators recheck saved prices every five minutes
and when returning to the page. Visitors never trigger shop scraping.
See [PRICE_UPDATES.md](PRICE_UPDATES.md) for the user-run migration and setup.

`npm run scrape:prices` still updates the checked-in `public/prices.json`
backup manually; it does not write to Supabase. The app uses that backup
if the database has no snapshot or is unavailable, labeled Varuhinnad.
Use `npm run scrape:prices -- --chaser=mahl` to refresh only juice, preserving
all other prices and observation dates. The same filter supports `limpa` and `arctic`.

Configured retailers are Coop Haapsalu, Rimi, and Selver, each with 0.5L, 0.7L,
and 1L links. Coop prices refer specifically to the Haapsalu shop.
Each retailer also has a `chasers` URL map for `limpa` (traditional A. Le Coq
lemonade, 1.5L), `arctic` (Arctic Sport grapefruit, 1.5L), and `mahl` (Aura
multinektar, 1L). Their prices,
mandatory bottle deposits, and offer details are stored alongside the vodka
prices in Supabase (and the manual JSON backup). Only these three real chasers and the
no-chaser option are currently available; Cola and tonic placeholders are removed.

The scraper reads Rimi's matching JSON-LD EUR offer, Selver's public
VAT-inclusive product price from its page data, and Coop Haapsalu's main
product price block. Cart totals, unit prices, and loyalty-only prices are
excluded. No retailer JavaScript is executed.
Public offers retain their original price, discount percentage, and expiry
when the page provides one. Expired or stale discounts are not applied by the
calculator. Explicit registered-customer offers are shown separately and are
not automatically used; arbitrary employee/customer group prices are ignored.
The budget includes deposits, which are itemized in the overview. Existing
quantity rules are unchanged: one chaser per 0.5L/0.7L bottle, two per 1L
bottle. Juice uses 1L cartons and only charges a deposit if the shop specifies one.
Failed requests keep the previous price and its original observation date.
If every request fails, the existing JSON is left unchanged and the command fails.
The UI disables retailer options without a price for the selected size.
If no saved prices can be loaded, the calculator shows missing prices rather
than substituting made-up retailer prices.

Run `npm run test:prices` for extraction, failure handling, scheduling across
DST, atomic publication and duplicate-run tests. Tests never connect to Supabase.
