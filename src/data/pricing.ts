import { priceSourceConfigs } from "./priceSources";
import type { ProductOffer } from "./priceSources";
import type { BottleSize } from "../types";

export type PriceSource = {
    market: string;
    prices: Partial<Record<BottleSize, number>>;
    urls?: Partial<Record<BottleSize, string>>;
    checkedAt?: Partial<Record<BottleSize, string>>;
    offers?: Partial<Record<BottleSize, ProductOffer>>;
    chasers?: Record<string, ProductOffer>;
};
const sizes: BottleSize[] = [0.5, 0.7, 1];
export const validPrice = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;
const validOffer = (offer: ProductOffer | undefined, url?: string): offer is ProductOffer => Boolean(offer && url &&
    offer.url === url && validPrice(offer.price) && validPrice(offer.regularPrice) && offer.regularPrice >= offer.price &&
    typeof offer.deposit === "number" && Number.isFinite(offer.deposit) && offer.deposit >= 0 &&
    typeof offer.checkedAt === "string" && Number.isFinite(Date.parse(offer.checkedAt)));

export const initialSources: PriceSource[] = priceSourceConfigs.map(config => ({ market: config.market, prices: {}, urls: config.products }));

export const parseSnapshot = (payload: { sources?: PriceSource[]; scrapedAt?: string }): PriceSource[] => {
    if (!Array.isArray(payload?.sources)) return initialSources;
    return priceSourceConfigs.map(config => {
        const source = payload.sources!.find(item => item?.market === config.market);
        const knownSizes = sizes.filter(size => validPrice(source?.prices?.[size]) && source?.urls?.[size] === config.products[size]);
        return {
            market: config.market, urls: config.products,
            prices: Object.fromEntries(knownSizes.map(size => [size, source!.prices[size]])),
            checkedAt: Object.fromEntries(knownSizes.map(size => [size, source!.checkedAt?.[size] ?? (source!.checkedAt ? undefined : payload.scrapedAt)])),
            offers: Object.fromEntries(knownSizes.filter(size => validOffer(source?.offers?.[size], config.products[size])).map(size => [size, source!.offers![size]])),
            chasers: Object.fromEntries(Object.entries(config.chasers ?? {}).filter(([id, url]) => validOffer(source?.chasers?.[id], url)).map(([id]) => [id, source!.chasers![id]])),
        };
    });
};

export const currentOffer = (offer?: ProductOffer): ProductOffer | undefined => {
    if (!offer) return undefined;
    const expired = Boolean(offer.validUntil && Date.parse(offer.validUntil) < Date.now());
    const stale = Date.now() - Date.parse(offer.checkedAt) > 7 * 24 * 60 * 60 * 1000;
    const price = expired || stale ? offer.regularPrice : offer.price;
    return { ...offer, price, discountPercent: Math.round((offer.regularPrice - price) / offer.regularPrice * 100),
        customerPrice: !expired && !stale && validPrice(offer.customerPrice) && offer.customerPrice < price ? offer.customerPrice : undefined };
};

export const bottleOffer = (source: PriceSource, size: BottleSize): ProductOffer | undefined => {
    const offer = currentOffer(source.offers?.[size]);
    if (offer) return offer;
    const price = source.prices[size];
    if (!validPrice(price)) return undefined;
    return { price, regularPrice: price, discountPercent: 0, deposit: 0,
        url: source.urls?.[size] ?? "", checkedAt: source.checkedAt?.[size] ?? "" };
};
