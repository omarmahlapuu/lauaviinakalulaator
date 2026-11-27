import { load } from "cheerio";
import { parseExpressionAt } from "acorn";

const validPrice = value => typeof value === "number" && Number.isFinite(value) && value > 0;
const hasType = (node, type) => [node?.["@type"]].flat().some(value =>
    typeof value === "string" && value.split(/[\/#]/).pop() === type
);
const moneyValue = value => {
    const price = typeof value === "number" ? value :
        /^\d+(?:[.,]\d{1,2})?$/.test(String(value)) ? Number(String(value).replace(",", ".")) : NaN;
    if (!validPrice(price)) throw new Error("Invalid product price");
    const rounded = Math.round(price * 100) / 100;
    if (!validPrice(rounded)) throw new Error("Invalid product price");
    return rounded;
};

// Shop timestamps without an offset are local to Estonia, including summer time.
const shopDate = value => {
    if (!value) return undefined;
    const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}):(\d{2}))?$/);
    if (!match) {
        const timestamp = Date.parse(value);
        return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : undefined;
    }
    const [, year, month, day, hour = "23", minute = "59", second = "59"] = match;
    const local = Date.UTC(+year, +month - 1, +day, +hour, +minute, +second);
    let guess = local;
    const formatter = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Europe/Tallinn", year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
    });
    for (let index = 0; index < 2; index++) {
        const parts = Object.fromEntries(formatter.formatToParts(new Date(guess)).map(part => [part.type, part.value]));
        const rendered = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
        guess -= rendered - local;
    }
    return new Date(guess).toISOString();
};

const makeOffer = (data, now) => {
    let price = moneyValue(data.price);
    const regularPrice = data.regularPrice == null ? price : Math.max(price, moneyValue(data.regularPrice));
    const validUntil = shopDate(data.validUntil);
    const validFrom = shopDate(data.validFrom);
    if ((validUntil && Date.parse(validUntil) < Date.parse(now)) || (validFrom && Date.parse(validFrom) > Date.parse(now))) {
        if (regularPrice === price) throw new Error("Offer is outside its validity period; no regular price available");
        price = regularPrice;
    }
    const deposit = data.deposit == null || Number(data.deposit) === 0 ? 0 : moneyValue(data.deposit);
    const customerPrice = data.customerPrice != null ? moneyValue(data.customerPrice) : undefined;
    return {
        price, regularPrice, deposit,
        discountPercent: Math.round((regularPrice - price) / regularPrice * 100),
        ...(price < regularPrice && validUntil ? { validUntil } : {}),
        ...(customerPrice && customerPrice < price ? { customerPrice, customerLabel: "Kliendihind" } : {}),
    };
};

const parseSelverOffer = ($, url, now) => {
    const prefix = "window.__INITIAL_STATE__=";
    const script = $("script").map((_, element) => $(element).text().trim()).get().find(text => text.startsWith(prefix));
    if (!script) throw new Error("Selver product data not found");
    const expression = parseExpressionAt(script, prefix.length, { ecmaVersion: "latest" });
    const state = JSON.parse(script.slice(prefix.length, expression.end));
    const product = state.product?.current;
    const slug = new URL(url).pathname.split("/").filter(Boolean).pop();
    if (!product || product.url_key !== slug) throw new Error("Selver product URL does not match");
    if (state.config?.i18n?.currencyCode !== "EUR") throw new Error("Selver currency must be EUR");
    const publicPrice = product.prices?.find(price => price.customer_group_id === 0);
    // Other group IDs can mean employee or restricted prices; do not advertise their minimum as a card offer.
    const registeredPrice = product.prices?.find(price => price.customer_group_id === 1 && price.is_discount === true);
    const price = publicPrice?.final_price ?? product.final_price_incl_tax;
    const regularPrice = publicPrice?.original_price ?? product.original_price_incl_tax ?? product.regular_price ?? price;
    const discounted = moneyValue(regularPrice) > moneyValue(price);
    const depositData = product.extension_attributes?.deposit_data;
    return makeOffer({
        price, regularPrice,
        deposit: depositData ? Number(depositData.price_incl_tax) * Number(depositData.qty ?? 1) : 0,
        customerPrice: registeredPrice?.final_price,
        validFrom: discounted ? product.special_from_date : undefined,
        validUntil: discounted ? product.special_to_date : undefined,
    }, now);
};

const normalizedUrl = url => {
    const parsed = new URL(url);
    return parsed.origin + parsed.pathname.replace(/\/$/, "");
};
const amountValue = ($, amount) => {
    if (amount.length !== 1 || amount.find(".woocommerce-Price-currencySymbol").text().trim() !== "€") throw new Error("EUR product price not found");
    const copy = amount.clone();
    copy.find(".woocommerce-Price-currencySymbol").remove();
    return moneyValue(copy.text().replace(/\s/g, ""));
};

const parseCoopOffer = ($, url, now) => {
    const canonical = $('link[rel="canonical"]').attr("href");
    if (!canonical || normalizedUrl(canonical) !== normalizedUrl(url)) throw new Error("Coop product URL does not match");
    const product = $('[data-elementor-type="product"]');
    if (product.length !== 1 || !product.find("h1").text().trim()) throw new Error("Coop main product not found");
    const block = product.find(".elementor-widget-woocommerce-product-price");
    if (block.length !== 1) throw new Error("Coop EUR product price not found");
    const priceBlock = block.find(".price").clone();
    const oldPrice = priceBlock.find("del .woocommerce-Price-amount");
    const regularPrice = oldPrice.length ? amountValue($, oldPrice) : undefined;
    priceBlock.find("del, .perweight").remove();
    const amount = priceBlock.find("ins .woocommerce-Price-amount").length ?
        priceBlock.find("ins .woocommerce-Price-amount") : priceBlock.find(".woocommerce-Price-amount");
    const price = amountValue($, amount);
    let deposit = 0;
    product.find('.woofs-product[data-name]').filter((_, element) => /^pant\b/i.test($(element).attr("data-name"))).each((_, element) => {
        const item = $(element);
        deposit += moneyValue(item.attr("data-price-ori")) * Number(item.attr("data-qty") ?? 1);
    });
    return makeOffer({ price, regularPrice, deposit }, now);
};

const parseRimiOffer = ($, url, now) => {
    const products = [];
    const visit = node => {
        if (!node || typeof node !== "object") return;
        if (hasType(node, "Product")) products.push(node);
        if (Array.isArray(node)) node.forEach(visit);
        else if (node["@graph"]) visit(node["@graph"]);
    };
    $('script[type="application/ld+json"]').each((_, element) => {
        try { visit(JSON.parse($(element).text())); }
        catch { /* Ignore malformed, unrelated structured-data blocks. */ }
    });
    const productId = new URL(url).pathname.split("/").filter(Boolean).pop();
    const product = products.find(product =>
        [product.sku, product.productID, product.gtin, product.gtin13, product.gtin14].some(id => String(id) === productId)
    );
    if (!product) throw new Error("Matching product not found in structured data");
    const offers = [product.offers].flat().filter(Boolean);
    const offer = offers.find(offer => hasType(offer, "Offer") && offer.priceCurrency === "EUR" &&
        /^(?:\d+)(?:[.,]\d{1,2})?$/.test(String(offer.price)) && validPrice(Number(String(offer.price).replace(",", ".")))
    );
    if (!offer) throw new Error("No valid EUR offer found for this product");
    const root = $(`[data-product-code="${productId}"]`);
    const oldText = root.find(".price .price__old-price").first().text().replace(/[€\s]/g, "");
    const depositText = root.find(".message").map((_, element) => $(element).text().trim()).get().find(text => /^Pant\s/i.test(text));
    const depositMatch = depositText?.match(/^Pant\s+(\d+[.,]\d{2})\s*€/i);
    return makeOffer({
        price: offer.price,
        regularPrice: oldText || undefined,
        deposit: depositMatch ? depositMatch[1] : 0,
        validUntil: offer.priceValidUntil,
    }, now);
};

export const parseProductOffer = (html, url, { now = new Date().toISOString() } = {}) => {
    const $ = load(html);
    const host = new URL(url).hostname;
    if (host === "www.selver.ee" || host === "selver.ee") return parseSelverOffer($, url, now);
    if (host === "coophaapsalu.ee" || host === "www.coophaapsalu.ee") return parseCoopOffer($, url, now);
    return parseRimiOffer($, url, now);
};
export const parseProductPrice = (html, url, options) => parseProductOffer(html, url, options).price;

export const scrapeSource = async (config, previous, { fetchImpl = fetch, now = new Date().toISOString(), previousScrapedAt, concurrency = 1, timeoutMs = 20000, signal } = {}) => {
    const prices = {}, checkedAt = {}, errors = {}, offers = {}, chasers = {};
    const mapEntries = async (entries, visit) => {
        let cursor = 0;
        await Promise.all(Array.from({ length: Math.min(entries.length, Math.max(1, Math.min(6, concurrency))) }, async () => {
            while (cursor < entries.length) await visit(entries[cursor++]);
        }));
    };
    const fetchOffer = async url => {
        const headers = { accept: "text/html", "accept-language": "et-EE,et;q=0.9,en;q=0.8", "user-agent": "LauaViinPriceChecker/1.0" };
        if (["www.selver.ee", "selver.ee"].includes(new URL(url).hostname)) headers["x-not-human-user-agent"] = "true";
        const controller = new AbortController();
        const abort = () => controller.abort();
        const timer = setTimeout(abort, timeoutMs);
        if (signal?.aborted) controller.abort(); else signal?.addEventListener("abort", abort, { once: true });
        try {
            const response = await fetchImpl(url, { headers, signal: controller.signal });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            if (response.url && normalizedUrl(response.url) !== normalizedUrl(url)) throw new Error("Product URL redirected to another page");
            // Cap HTML before parsing; a shop error page must not exhaust a function's memory.
            const reader = response.body?.getReader();
            let html = "";
            if (reader) {
                const decoder = new TextDecoder(); let bytes = 0;
                try {
                    for (;;) {
                        const { done, value } = await reader.read(); if (done) break;
                        bytes += value.byteLength;
                        if (bytes > 4_000_000) { await reader.cancel(); throw new Error("Product page is too large"); }
                        html += decoder.decode(value, { stream: true });
                    }
                    html += decoder.decode();
                } finally { reader.releaseLock(); }
            } else html = await response.text();
            return { ...parseProductOffer(html, url, { now }), url, checkedAt: now };
        } finally { clearTimeout(timer); signal?.removeEventListener("abort", abort); }
    };
    await mapEntries(Object.entries(config.products), async ([size, url]) => {
        try {
            offers[size] = await fetchOffer(url);
            prices[size] = offers[size].price;
            checkedAt[size] = now;
        } catch (error) {
            errors[size] = error instanceof Error ? error.message : String(error);
            if (previous?.urls?.[size] === url && validPrice(previous.prices?.[size])) {
                prices[size] = previous.prices[size];
                if (previous.offers?.[size]) offers[size] = previous.offers[size];
                const previousDate = previous.checkedAt?.[size] ?? previousScrapedAt;
                if (previousDate) checkedAt[size] = previousDate;
            }
        }
    });
    await mapEntries(Object.entries(config.chasers ?? {}), async ([id, url]) => {
        try { chasers[id] = await fetchOffer(url); }
        catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            errors[`chaser:${id}`] = message;
            if (previous?.chasers?.[id]?.url === url && validPrice(previous.chasers[id].price)) {
                chasers[id] = { ...previous.chasers[id], error: message };
            }
        }
    });
    return { market: config.market, prices, urls: config.products, checkedAt, errors, offers, chasers };
};
