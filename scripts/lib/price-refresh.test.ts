import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { PRICE_CRON, priceSlot } from "../../src/server/prices/schedule";
import { refreshPrices, type PriceStore, type Snapshot, type RefreshStatus } from "../../src/server/prices/refresh";
import { readPrices } from "../../src/server/prices/read";
import { scrapeSource } from "./prices.mjs";
import fallback from "../../public/prices.json";
import configs from "../../src/data/priceSources.json";
import deploySucceeded from "../../netlify/functions/deploy-succeeded";

const now = new Date("2026-11-27T04:00:00Z");
function memoryStore(initial: Snapshot | null = null) {
    let snapshot = initial, token: string | null = null, lastSlot = "";
    const finishes: { status: RefreshStatus; slot: string | null; snapshot: Snapshot | null }[] = [];
    let claims = 0;
    const store: PriceStore = {
        async load() { return snapshot; },
        async claim(slot, id) { claims++; if (token || (slot !== null && lastSlot >= slot)) return null; token = id; return { snapshot }; },
        async finish(slot, id, fresh, status) {
            if (token !== id) return false;
            if (fresh) snapshot = fresh;
            if (slot !== null) lastSlot = slot;
            token = null; finishes.push({ status, slot, snapshot: fresh }); return true;
        },
    };
    return { store, finishes, get claims() { return claims; } };
}
function page(url: string) {
    const parsed = new URL(url), slug = parsed.pathname.split("/").filter(Boolean).at(-1);
    if (parsed.hostname.includes("rimi")) return `<script type="application/ld+json">${JSON.stringify({ "@type": "Product", sku: slug, offers: { "@type": "Offer", priceCurrency: "EUR", price: "8.00" } })}</script>`;
    if (parsed.hostname.includes("selver")) return `<script>window.__INITIAL_STATE__=${JSON.stringify({ config: { i18n: { currencyCode: "EUR" } }, product: { current: { url_key: slug, prices: [{ customer_group_id: 0, final_price: 8, original_price: 10 }] } } })};</script>`;
    return `<link rel="canonical" href="${url}"><div data-elementor-type="product"><h1>Product</h1><div class="elementor-widget-woocommerce-product-price"><p class="price"><span class="woocommerce-Price-amount">8.00<span class="woocommerce-Price-currencySymbol">€</span></span></p></div></div>`;
}
const success: typeof fetch = async input => new Response(page(String(input)));
const failure: typeof fetch = async () => new Response("Unavailable", { status: 503 });

test("three Tallinn refreshes each day throughout a year, including both DST transitions", () => {
    assert.equal(PRICE_CRON, "0 3,4,9,10,14,15 * * *");
    const hours = [3, 4, 9, 10, 14, 15];
    for (let day = Date.UTC(2026, 0, 1); day < Date.UTC(2027, 0, 1); day += 86400_000) {
        const slots = hours.map(hour => priceSlot(new Date(day + hour * 3600_000))).filter(Boolean);
        assert.deepEqual(slots.map(slot => slot!.slice(-2)), ["06", "12", "17"]);
    }
    assert.equal(priceSlot(new Date("2026-07-01T03:00:00Z")), "2026-07-01T06");
    assert.equal(priceSlot(now), "2026-11-27T06");
});
test("off-hours do not read the database or scrape shops", async () => {
    const db = memoryStore();
    assert.deepEqual(await refreshPrices(db.store, { now: new Date("2026-11-27T05:00:00Z"), fetchImpl: success }), { status: "not-due" });
    assert.equal(db.claims, 0);
});
test("deployments refresh off-hours without consuming or resetting scheduled slots", async () => {
    const db = memoryStore();
    await refreshPrices(db.store, { now, fetchImpl: success });
    const deployedAt = new Date("2026-11-27T05:15:00Z");
    for (let deploy = 0; deploy < 2; deploy++) {
        const result = await refreshPrices(db.store, { now: deployedAt, trigger: "deployment", fetchImpl: success });
        assert.equal(result.status, "ok"); assert.equal(result.updated, 18);
        assert.equal(result.slot, null);
    }
    assert.equal((await db.store.load())!.scrapedAt, deployedAt.toISOString());
    assert.equal((await refreshPrices(db.store, { now, fetchImpl: success })).status, "already-claimed");
    const next = await refreshPrices(db.store, { now: new Date("2026-11-27T10:00:00Z"), fetchImpl: success });
    assert.equal(next.status, "ok");
    assert.equal(next.slot, "2026-11-27T12");
});
test("deployments share the active lease and retain old prices on total outage", async () => {
    const db = memoryStore(fallback); let requests = 0;
    const options = { now, trigger: "deployment" as const, fetchImpl: async () => { requests++; return new Response("Unavailable", { status: 503 }); } };
    const results = await Promise.all([refreshPrices(db.store, options), refreshPrices(db.store, options)]);
    assert(results.some(result => result.status === "already-claimed"));
    assert(results.some(result => result.status === "failed"));
    assert.equal(requests, 18);
    assert.deepEqual(await db.store.load(), fallback);
    assert.equal(db.finishes[0].slot, null);
});
test("deploy event skips previews and missing production context without touching the database", async () => {
    for (const payload of [{ context: "deploy-preview" }, { context: "branch-deploy" }, {}, null]) {
        await deploySucceeded(new Request("https://example.org", { method: "POST", body: JSON.stringify({ payload }) }));
    }
});
test("all 18 configured prices save atomically, with offers and observation times", async () => {
    const db = memoryStore(); const urls: string[] = [];
    const result = await refreshPrices(db.store, { now, fetchImpl: async input => { urls.push(String(input)); return success(input); } });
    assert.equal(result.status, "ok"); assert.equal(result.updated, 18); assert.equal(db.finishes.length, 1);
    assert.equal(new Set(urls).size, 18);
    assert.deepEqual(new Set(urls), new Set(configs.flatMap(config => [...Object.values(config.products), ...Object.values(config.chasers)])));
    const saved = (await db.store.load())!;
    for (const source of saved.sources) {
        assert.equal(source.prices["0.5"], 8);
        assert.equal(source.checkedAt["0.5"], now.toISOString());
        assert.equal(source.chasers.mahl.checkedAt, now.toISOString());
    }
    const selver = saved.sources.find(source => source.market === "Selver")!;
    assert.equal(selver.offers["0.5"].discountPercent, 20);
});
test("parallel and repeated invocations cannot scrape or publish a slot twice", async () => {
    const db = memoryStore(); let requests = 0;
    const fetchImpl: typeof fetch = async input => { requests++; return success(input); };
    const results = await Promise.all([refreshPrices(db.store, { now, fetchImpl }), refreshPrices(db.store, { now, fetchImpl })]);
    assert(results.some(result => result.status === "already-claimed")); assert.equal(requests, 18);
    assert.equal((await refreshPrices(db.store, { now, fetchImpl })).status, "already-claimed"); assert.equal(requests, 18);
});
test("a failed shop retains its prior prices, discounts and original timestamps", async () => {
    const db = memoryStore(fallback);
    const result = await refreshPrices(db.store, { now, fetchImpl: async input => String(input).includes("rimi.ee") ? failure(input) : success(input) });
    assert.equal(result.status, "partial"); assert.equal(result.updated, 12); assert.equal(result.failed, 6);
    const old = fallback.sources.find(source => source.market === "Rimi")!;
    const saved = (await db.store.load())!.sources.find(source => source.market === "Rimi")!;
    assert.deepEqual(saved.prices, old.prices); assert.deepEqual(saved.checkedAt, old.checkedAt); assert.deepEqual(saved.offers, old.offers);
    assert.equal(saved.chasers.limpa.checkedAt, old.chasers.limpa.checkedAt);
});
test("a total outage records failure without replacing the saved snapshot", async () => {
    const db = memoryStore(fallback);
    const result = await refreshPrices(db.store, { now, fetchImpl: failure });
    assert.equal(result.status, "failed"); assert.equal(result.updated, 0);
    assert.equal(db.finishes[0].snapshot, null); assert.deepEqual(await db.store.load(), fallback);
});
test("a missing database/table fails before making any shop requests", async () => {
    let requests = 0; const db = memoryStore();
    db.store.claim = async () => { throw new Error("Missing table"); };
    await assert.rejects(refreshPrices(db.store, { now, fetchImpl: async input => { requests++; return success(input); } }), /Missing table/);
    assert.equal(requests, 0);
});
test("lost leases fail explicitly rather than reporting a successful save", async () => {
    const db = memoryStore(); db.store.finish = async () => false;
    await assert.rejects(refreshPrices(db.store, { now, fetchImpl: success }), /lease lost/);
});
test("the read endpoint reads only saved prices, with static backup on empty or unavailable DB", async () => {
    const db = memoryStore(fallback);
    assert.equal((await readPrices(db.store)).source, "database");
    assert.equal((await readPrices(memoryStore().store)).source, "fallback");
    const result = await readPrices({ load: async () => { throw new Error("private connection data"); } });
    assert.equal(result.source, "fallback"); assert(!JSON.stringify(result).includes("private connection data"));
    assert.equal(db.claims, 0);
});
test("scraper request timeouts preserve old prices and honor cancellation", async () => {
    const config = configs[1], previous = fallback.sources.find(source => source.market === config.market);
    const source = await scrapeSource({ market: config.market, products: { "0.5": config.products["0.5"] } }, previous, {
        timeoutMs: 10,
        fetchImpl: (_input: unknown, init: RequestInit) => new Promise((_resolve, reject) => init.signal!.addEventListener("abort", () => reject(new Error("Timeout")), { once: true })),
    });
    assert.equal(source.errors["0.5"], "Timeout"); assert.deepEqual(source.checkedAt["0.5"], previous!.checkedAt["0.5"]);
});
test("scraper rejects redirected and oversized product pages without replacing prices", async () => {
    const config = { market: "Rimi", products: { "0.5": configs[1].products["0.5"] } };
    const redirected = await scrapeSource(config, undefined, { fetchImpl: async () => ({ ok: true, url: "https://example.org/other" }) });
    assert.match(redirected.errors["0.5"], /redirected/);
    const huge = await scrapeSource(config, undefined, { fetchImpl: async () => new Response("x".repeat(4_000_001)) });
    assert.match(huge.errors["0.5"], /too large/); assert.deepEqual(huge.prices, {});
});
test("scheduled function, migration and store contract are server-only with no automatic DDL", () => {
    const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
    const fn = read("../../netlify/functions/refresh-prices.ts"), sql = read("../../supabase/migrations/20261127030000_create_price_snapshots.sql");
    assert(fn.includes(`schedule: "${PRICE_CRON}"`)); assert.match(sql, /enable row level security/);
    assert.match(sql, /revoke all privileges .* from public, anon, authenticated, service_role/);
    assert.match(sql, /grant select, insert, update .* to postgres/);
    assert.doesNotMatch(sql, /drop table|game_scores|create policy|insert into/i);
    const store = read("../../src/server/prices/store.ts");
    assert.match(store, /lease_token = \$\{token\}/); assert.match(store, /lease_until > now\(\)/);
    assert.match(store, /last_slot = coalesce\(\$\{slot\}::text, last_slot\)/);
    const deploy = read("../../netlify/functions/deploy-succeeded.ts");
    assert.match(deploy, /payload\?\.context !== "production"/);
    assert.match(deploy, /trigger: "deployment"/);
    assert.doesNotMatch(store, /create table|alter table/);
});
