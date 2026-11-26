import type { BottleSize } from "../types";
import sourceConfigs from "./priceSources.json";

export type ProductUrlMap = Partial<Record<BottleSize, string>>;

export type PriceSourceConfig = {
    market: string;
    products: ProductUrlMap;
    chasers?: Partial<Record<"limpa" | "arctic" | "mahl", string>>;
};

export type ProductOffer = {
    price: number;
    regularPrice: number;
    deposit: number;
    discountPercent: number;
    url: string;
    checkedAt: string;
    validUntil?: string;
    customerPrice?: number;
    customerLabel?: string;
    error?: string;
};

export const priceSourceConfigs: PriceSourceConfig[] = sourceConfigs;
export const marketLabel = (market: string) => market === "Coop Haapsalu" ? "Coop" : market;

