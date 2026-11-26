import assert from "node:assert/strict";
import { before, after, test } from "node:test";
import { createServer } from "vite";
import { createServer as createHttpServer } from "node:http";

let server, compareShops, chasers, parseSnapshot, priceSourceConfigs;
before(async () => {
    server = await createServer({ server: { middlewareMode: true, hmr: { server: createHttpServer() } }, appType: "custom" });
    ({ compareShops } = await server.ssrLoadModule("/src/data/shopComparison.ts"));
    ({ chasers } = await server.ssrLoadModule("/src/data/chasers.ts"));
    ({ parseSnapshot } = await server.ssrLoadModule("/src/data/pricing.ts"));
    ({ priceSourceConfigs } = await server.ssrLoadModule("/src/data/priceSources.ts"));
});
after(async () => { await server?.close(); });
const chaser = id => chasers.find(item => item.id === id);
const offer = (price, extra = {}) => ({ price, regularPrice: price, deposit: 0.1, discountPercent: 0, checkedAt: new Date().toISOString(), url: "https://example.com/product", ...extra });
const sources = () => [
    { market: "Coop", prices: { 0.5: 7.79, 1: 15.99 }, chasers: { limpa: offer(1.55) } },
    { market: "Rimi", prices: { 0.5: 7.19, 1: 17.35 }, chasers: { limpa: offer(1.39) } },
    { market: "Selver", prices: { 0.5: 7.39, 1: 16.05 }, chasers: { limpa: offer(1.58) } },
];

test("compares complete kits in cents, including the selected volume's chaser quantities and deposits", () => {
    const small = compareShops(sources(), 0.5, chaser("limpa"));
    assert.deepEqual(small.rows.map(row => row.total), [944, 868, 907]);
    assert.equal(small.cheapest, 868); assert.equal(small.maximum, 944);
    const large = compareShops(sources(), 1, chaser("limpa"));
    assert.deepEqual(large.rows.map(row => row.total), [1929, 2033, 1941]);
    assert.equal(large.cheapest, 1929);
    assert.deepEqual(large.rows.map(row => row.market), ["Coop", "Rimi", "Selver"]);
});

test("missing live chaser or bottle prices stay unavailable rather than becoming free", () => {
    const missing = sources(); delete missing[0].chasers.limpa; delete missing[1].prices[0.5];
    const result = compareShops(missing, 0.5, chaser("limpa"));
    assert.deepEqual(result.rows.map(row => row.total), [null, null, 907]);
    assert.equal(result.cheapest, 907);
    const empty = compareShops(missing, 0.7, chaser("limpa"));
    assert.equal(empty.cheapest, null); assert.equal(empty.maximum, 1);
});

test("without a chaser, only the vodka and its own deposit are charged", () => {
    const source = sources()[0]; source.offers = { 0.5: offer(7.79, { deposit: 0.2 }) };
    const result = compareShops([source], 0.5, chaser("none"));
    assert.deepEqual(result.rows[0], { market: "Coop", total: 799, vodka: 779, chaser: 0, deposit: 20 });
});

test("the chaser catalogue contains only none and the three configured real products", () => {
    assert.deepEqual(chasers.map(item => item.id), ["none", "limpa", "arctic", "mahl"]);
    assert(chasers.every(item => !("placeholderPrice" in item)));
    for (const item of chasers.filter(item => item.id !== "none")) {
        assert(priceSourceConfigs.every(config => config.chasers[item.id]));
    }
});

test("expired offers compare at regular prices and do not use loyalty-only prices", () => {
    const source = sources()[0];
    source.chasers.limpa = offer(1, { regularPrice: 2, customerPrice: 0.5, validUntil: "2020-01-01T00:00:00Z" });
    const result = compareShops([source], 0.5, chaser("limpa"));
    assert.equal(result.rows[0].total, 989);
});

test("all tied cheapest shops remain identifiable", () => {
    const source = sources()[0];
    const result = compareShops([source, { ...source, market: "Other" }], 0.5, chaser("limpa"));
    assert.equal(result.rows.filter(row => row.total === result.cheapest).length, 2);
});

test("Aura juice uses observed prices, one/two cartons, and no assumed bottle deposit", () => {
    assert.equal("placeholderPrice" in chaser("mahl"), false);
    assert.equal(chaser("mahl").volume, "1 L");
    const juiceSources = sources().map(source => ({ ...source, chasers:{ mahl:offer(1.89, { deposit:0 }) } }));
    const small = compareShops(juiceSources, 0.5, chaser("mahl"));
    assert.deepEqual(small.rows.map(row => row.total), [968, 908, 928]);
    assert(small.rows.every(row => row.chaser === 189 && row.deposit === 0));
    const large = compareShops(juiceSources, 1, chaser("mahl"));
    assert.deepEqual(large.rows.map(row => row.total), [1977, 2113, 1983]);
    assert(large.rows.every(row => row.chaser === 378 && row.deposit === 0));
    delete juiceSources[0].chasers.mahl;
    assert.equal(compareShops(juiceSources, 0.5, chaser("mahl")).rows[0].total, null);
});

test("juice snapshots require each retailer's configured Aura product URL", () => {
    const payload = { sources:priceSourceConfigs.map(config => ({
        market:config.market, prices:{ 0.5:7 }, urls:config.products,
        chasers:{ mahl:offer(1.89, { deposit:0, url:config.chasers.mahl }) },
    })) };
    assert(parseSnapshot(payload).every(source => source.chasers.mahl.price === 1.89));
    payload.sources[0].chasers.mahl.url = priceSourceConfigs[0].chasers.limpa;
    assert.equal(parseSnapshot(payload)[0].chasers.mahl, undefined);
});
