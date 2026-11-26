# Laua Viina Kalkulaator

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
vertices repeatedly. All sizes share the model's embedded label artwork.
The model turns automatically in a frameless studio view with a spotlight and
contact shadow. It keeps its original speed facing forward, easing to 50% faster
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

## Mini-Game

The header's Minimäng button opens Ära puutu laudurit without resetting the
calculator. The calculator's renderer pauses while hidden; its soundtrack
keeps playing. The game is sharp regardless of the calculator's blur setting,
and game actions never increment the virtual-shots counter.

Drag/swipe through Limpa, Arctic and Aura models; each starts at 10 points.
Additional cuts in the same swipe within 0.4 seconds earn 5 extra points per
combo level, capped at 30 points per target. Laua Viin is a hazard. Slicing it
or losing a chaser costs one of three lives; letting vodka fall is safe.
Rounds last up to 45 seconds, with denser waves and more hazards over time.
Matter.js handles trajectories and swept collision queries. Three.js renders
the existing GLBs, clipped halves, liquid spray and a short blade trail.

Pause/resume, restart, separate game-sound mute, and keyboard target buttons
are provided. Escape pauses a running game, or closes a non-running game.
Hidden tabs and orientation/viewport changes pause play until resumed.
Reduced motion limits spray and removes decorative animation, not essential
game movement. Scores are stored locally under `lauaviin:ninja:best`; blocked
storage does not prevent playing. Models are released when the game closes.
Run `npm run test:game` for scoring, collisions, lives, timing and storage tests.

## Shop Prices

Add product links to `src/data/priceSources.json`. Both the scraper and the
React app read this configuration. Keys are bottle sizes in litres:
`"0.5"`, `"0.7"`, and `"1"`. Omit sizes without a product link.

Run `npm run scrape:prices` to update `public/prices.json`, then refresh
the app. Updates are manual; no scheduled job is configured.
Use `npm run scrape:prices -- --chaser=mahl` to refresh only juice, preserving
all other prices and observation dates. The same filter supports `limpa` and `arctic`.

Configured retailers are Coop Haapsalu, Rimi, and Selver, each with 0.5L, 0.7L,
and 1L links. Coop prices refer specifically to the Haapsalu shop.
Each retailer also has a `chasers` URL map for `limpa` (traditional A. Le Coq
lemonade, 1.5L), `arctic` (Arctic Sport grapefruit, 1.5L), and `mahl` (Aura
multinektar, 1L). Their prices,
mandatory bottle deposits, and offer details are stored alongside the vodka
prices in `public/prices.json`. Only these three real chasers and the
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

Run `npm run test:prices` for the price extraction and failure-handling tests.

## Vite Template

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react/README.md) uses [Babel](https://babeljs.io/) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type aware lint rules:

- Configure the top-level `parserOptions` property like this:

```js
   parserOptions: {
    ecmaVersion: 'latest',
    sourceType: 'module',
    project: ['./tsconfig.json', './tsconfig.node.json'],
    tsconfigRootDir: __dirname,
   },
```

- Replace `plugin:@typescript-eslint/recommended` to `plugin:@typescript-eslint/recommended-type-checked` or `plugin:@typescript-eslint/strict-type-checked`
- Optionally add `plugin:@typescript-eslint/stylistic-type-checked`
- Install [eslint-plugin-react](https://github.com/jsx-eslint/eslint-plugin-react) and add `plugin:react/recommended` & `plugin:react/jsx-runtime` to the `extends` list
