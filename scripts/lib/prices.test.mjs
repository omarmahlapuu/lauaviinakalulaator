import assert from "node:assert/strict";
import test from "node:test";
import { parseProductOffer, parseProductPrice, scrapeSource } from "./prices.mjs";

const url = "https://www.rimi.ee/epood/ee/tooted/alkohol/viin/p/101366";
const product = (overrides = {}) => ({
    "@type": "Product",
    sku: "101366",
    name: "Viin Laua 40% 0,5l",
    offers: { "@type": "Offer", priceCurrency: "EUR", price: "7.19" },
    ...overrides,
});
const html = data => `<script type="application/ld+json">${JSON.stringify(data)}</script>`;

test("reads the matching product, ignoring cart totals, unit prices, and recommended products", () => {
    const page = '<span>0.00 €</span><span>14,38 €/l</span>' +
        html(product({ sku: "other", offers: { "@type": "Offer", priceCurrency: "EUR", price: "1.99" } })) +
        html(product());
    assert.equal(parseProductPrice(page, url), 7.19);
});

test("supports JSON-LD graphs and offer arrays", () => {
    assert.equal(parseProductPrice(html({ "@graph": [product({
        offers: [{ "@type": "Offer", priceCurrency: "USD", price: "2.00" }, { "@type": "Offer", priceCurrency: "EUR", price: "7,19" }],
    })] }), url), 7.19);
});

test("rejects an unrelated product or invalid price instead of guessing", () => {
    assert.throws(() => parseProductPrice(html(product({ sku: "other" })), url), /Matching product/);
    for (const price of ["", "NaN", "Infinity", "-7", "0", "7.19 sale"]) {
        assert.throws(() => parseProductPrice(html(product({ offers: { "@type": "Offer", priceCurrency: "EUR", price } })), url), /No valid EUR/);
    }
    assert.throws(() => parseProductPrice(html(product({ offers: { "@type": "Offer", priceCurrency: "USD", price: "7.19" } })), url), /No valid EUR/);
});

test("a malformed unrelated JSON block does not prevent extraction", () => {
    assert.equal(parseProductPrice('<script type="application/ld+json">broken</script>' + html(product()), url), 7.19);
});

test("only fetches configured bottle sizes", async () => {
    const calls = [];
    const result = await scrapeSource({ market: "Rimi", products: { "0.5": url } }, undefined, {
        now: "2026-11-26T12:00:00.000Z",
        fetchImpl: async request => { calls.push(request); return { ok: true, text: async () => html(product()) }; },
    });
    assert.deepEqual(calls, [url]);
    assert.deepEqual(result.prices, { "0.5": 7.19 });
    assert.equal(result.checkedAt["0.5"], "2026-11-26T12:00:00.000Z");
    assert.deepEqual(result.errors, {});
});

test("failed fetches preserve the previous price and observation date", async () => {
    const previous = { prices: { "0.5": 7.15 }, urls: { "0.5": url }, checkedAt: { "0.5": "2026-06-11T09:50:34.127Z" } };
    const result = await scrapeSource({ market: "Rimi", products: { "0.5": url } }, previous, {
        fetchImpl: async () => ({ ok: false, status: 404 }),
    });
    assert.deepEqual(result.prices, previous.prices);
    assert.deepEqual(result.checkedAt, previous.checkedAt);
    assert.equal(result.errors["0.5"], "HTTP 404");
});

test("changed product URLs cannot inherit another product's previous price", async () => {
    const previous = { prices: { "0.5": 7.15 }, urls: { "0.5": "https://example.com/other" } };
    const result = await scrapeSource({ market: "Rimi", products: { "0.5": url } }, previous, {
        fetchImpl: async () => { throw new Error("Offline"); },
    });
    assert.deepEqual(result.prices, {});
    assert.deepEqual(result.checkedAt, {});
});

const selverUrl = "https://www.selver.ee/laua-viin-liviko-50-cl";
const selverPage = (current = {}, config = {}) => {
    const state = {
        config: { i18n: { currencyCode: "EUR" }, ...config },
        product: { current: {
            url_key: "laua-viin-liviko-50-cl", price: 5.96, final_price_incl_tax: 7.389999999999999,
            prices: [{ customer_group_id: 4, final_price: 6.65 }, { customer_group_id: 0, final_price: 7.39 }],
            ...current,
        } },
    };
    return `<script type="application/ld+json">[object Object]</script><script>window.__INITIAL_STATE__=${JSON.stringify(state)};(function(){throw new Error("must never execute");}());</script>`;
};

test("Selver uses the public VAT-inclusive price, not loyalty or net prices", () => {
    assert.equal(parseProductPrice(selverPage(), selverUrl), 7.39);
});

test("Selver can use the explicit VAT-inclusive price when no price groups exist", () => {
    assert.equal(parseProductPrice(selverPage({ prices: [] }), selverUrl), 7.39);
});

test("Selver rejects an unrelated product and unknown currency", () => {
    assert.throws(() => parseProductPrice(selverPage({ url_key: "other-product" }), selverUrl), /does not match/);
    assert.throws(() => parseProductPrice(selverPage({}, { i18n: { currencyCode: "USD" } }), selverUrl), /currency/);
});

const coopUrl = "https://coophaapsalu.ee/toode/laua-viin-40-0-5l/";
const coopAmount = value => `<span class="woocommerce-Price-amount"><bdi>${value}&nbsp;<span class="woocommerce-Price-currencySymbol">€</span></bdi></span>`;
const coopPage = (price, canonical = coopUrl, extra = "") => `
    <link rel="canonical" href="${canonical}">
    <div class="cart">${coopAmount("0,00")}</div>
    <div data-elementor-type="product"><h1>Viin Laua 40% 0.5L</h1>
      <div class="elementor-widget-woocommerce-product-price"><p class="price">${price}</p><div class="perweight">15,58 €/L</div></div>
      <div class="related">${coopAmount("1,99")}</div>${extra}
    </div>`;

test("Coop reads the main product price, excluding cart and unit prices", () => {
    assert.equal(parseProductPrice(coopPage(coopAmount("7,79")), coopUrl), 7.79);
});

test("Coop selects the sale price and ignores crossed-out prices", () => {
    assert.equal(parseProductPrice(coopPage(`<del>${coopAmount("8,99")}</del><ins>${coopAmount("7,79")}</ins>`), coopUrl), 7.79);
});

test("Coop rejects redirects to other products and ambiguous prices", () => {
    assert.throws(() => parseProductPrice(coopPage(coopAmount("7,79"), "https://coophaapsalu.ee/other"), coopUrl), /does not match/);
    assert.throws(() => parseProductPrice(coopPage(coopAmount("7,79") + coopAmount("8,99")), coopUrl), /not found/);
});

const campaignTime = { now: "2026-11-26T12:00:00Z" };
const rimiSalePage = () => html(product({
    offers: { "@type": "Offer", priceCurrency: "EUR", price: "1.85", priceValidUntil: "2026-11-30T23:59:59+0200" },
})) + `<div data-product-code="101366"><div class="price"><p class="price__old-price">2,05€</p></div><p class="message">Pant 0,10 €</p></div>`;

test("Rimi extracts original price, sale percentage, expiry and deposit separately", () => {
    const offer = parseProductOffer(rimiSalePage(), url, campaignTime);
    assert.equal(offer.price, 1.85);
    assert.equal(offer.regularPrice, 2.05);
    assert.equal(offer.discountPercent, 10);
    assert.equal(offer.deposit, 0.1);
    assert.equal(offer.validUntil, "2026-11-30T21:59:59.000Z");
});

test("expired Rimi offers fall back to the displayed regular price", () => {
    const offer = parseProductOffer(rimiSalePage(), url, { now: "2026-12-01T12:00:00Z" });
    assert.equal(offer.price, 2.05);
    assert.equal(offer.discountPercent, 0);
    assert.equal(offer.validUntil, undefined);
});

test("unrelated product discounts and deposits do not leak into the selected product", () => {
    const page = html(product()) + '<div data-product-code="other"><div class="price"><p class="price__old-price">9,99€</p></div><p class="message">Pant 0,20 €</p></div>';
    const offer = parseProductOffer(page, url, campaignTime);
    assert.equal(offer.price, 7.19);
    assert.equal(offer.discountPercent, 0);
    assert.equal(offer.deposit, 0);
});

test("Selver reports deposit but does not advertise restricted employee/group prices", () => {
    const offer = parseProductOffer(selverPage({
        extension_attributes: { deposit_data: { price_incl_tax: 0.1, qty: 1 } },
    }), selverUrl, campaignTime);
    assert.equal(offer.price, 7.39);
    assert.equal(offer.deposit, 0.1);
    assert.equal(offer.discountPercent, 0);
    assert.equal(offer.customerPrice, undefined);
});

test("Selver marks registered-customer offers without replacing the public price", () => {
    const offer = parseProductOffer(selverPage({
        prices: [{ customer_group_id: 0, final_price: 1.82, original_price: 1.82 }, { customer_group_id: 1, is_discount: true, final_price: 1.64 }],
    }), selverUrl, campaignTime);
    assert.equal(offer.price, 1.82);
    assert.equal(offer.customerPrice, 1.64);
    assert.equal(offer.customerLabel, "Kliendihind");
    assert.equal(offer.discountPercent, 0);
});

test("future Selver campaigns are not advertised as current sales", () => {
    const offer = parseProductOffer(selverPage({
        prices: [{ customer_group_id: 0, final_price: 1.19, original_price: 1.58 }],
        special_from_date: "2026-12-01 00:00:01", special_to_date: "2027-01-04 23:59:59",
    }), selverUrl, campaignTime);
    assert.equal(offer.price, 1.58);
    assert.equal(offer.discountPercent, 0);
});

test("Selver local expiry dates use Tallinn summer time", () => {
    const offer = parseProductOffer(selverPage({
        prices: [{ customer_group_id: 0, final_price: 1.19, original_price: 1.58 }],
        special_from_date: "2026-06-01 00:00:01", special_to_date: "2026-07-01 23:59:59",
    }), selverUrl, { now: "2026-06-20T12:00:00Z" });
    assert.equal(offer.price, 1.19);
    assert.equal(offer.validUntil, "2026-07-01T20:59:59.000Z");
});

test("Coop deposits come from the primary product's mandatory packaging, not recommendations", () => {
    const extra = '<div class="woofs-product" data-name="Pant B plastpakend üle 0.5L" data-price-ori="0.1" data-qty="1"></div>';
    const offer = parseProductOffer(coopPage(`<del>${coopAmount("2,05")}</del><ins>${coopAmount("1,85")}</ins>`, coopUrl, extra), coopUrl, campaignTime);
    assert.equal(offer.price, 1.85);
    assert.equal(offer.regularPrice, 2.05);
    assert.equal(offer.discountPercent, 10);
    assert.equal(offer.deposit, 0.1);
});

test("chaser fetch failures preserve their own observation date and discount metadata", async () => {
    const record = { price: 1.85, regularPrice: 2.05, deposit: 0.1, discountPercent: 10, validUntil: "2026-11-30T21:59:59Z", url, checkedAt: "2026-11-26T12:00:00Z" };
    const result = await scrapeSource({ market: "Rimi", products: {}, chasers: { arctic: url } }, { chasers: { arctic: record } }, {
        now: "2026-11-27T12:00:00Z", fetchImpl: async () => ({ ok: false, status: 503 }),
    });
    assert.equal(result.chasers.arctic.checkedAt, record.checkedAt);
    assert.equal(result.chasers.arctic.regularPrice, record.regularPrice);
    assert.equal(result.errors["chaser:arctic"], "HTTP 503");
});

test("Rimi juice offers retain discounts without assuming a lemonade bottle deposit", () => {
    const juiceUrl = "https://www.rimi.ee/epood/ee/tooted/joogid/mahlad-mahlajoogid-ja-siirupid/mahlad-joogid---multipuuvilja/multinektar-aura-1l/p/101178";
    const page = html(product({ sku:"101178", name:"Multinektar Aura 1l", offers:{ "@type":"Offer", priceCurrency:"EUR", price:"1.89" } })) +
        '<div data-product-code="101178"><div class="price"><p class="price__old-price">2,09€</p></div></div>' +
        '<div data-product-code="other"><p class="message">Pant 0,10 €</p></div>';
    const offer = parseProductOffer(page, juiceUrl, campaignTime);
    assert.equal(offer.price, 1.89);
    assert.equal(offer.discountPercent, 10);
    assert.equal(offer.deposit, 0);
});

test("Selver juice reads its own public price and no deposit for a carton", () => {
    const page = selverPage({ url_key:"multinektar-aura-1-l", prices:[{ customer_group_id:0, final_price:1.89 }], extension_attributes:{} });
    const offer = parseProductOffer(page, "https://www.selver.ee/multinektar-aura-1-l", campaignTime);
    assert.equal(offer.price, 1.89);
    assert.equal(offer.deposit, 0);
});

test("Coop juice reads the carton offer without inventing packaging fees", () => {
    const juiceUrl = "https://coophaapsalu.ee/toode/multinektar-aura-1l/";
    const offer = parseProductOffer(coopPage(coopAmount("1,89"), juiceUrl), juiceUrl, campaignTime);
    assert.equal(offer.price, 1.89);
    assert.equal(offer.deposit, 0);
});
