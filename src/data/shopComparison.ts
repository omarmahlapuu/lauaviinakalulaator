import { bottleOffer, currentOffer } from "./pricing";
import type { PriceSource } from "./pricing";
import type { Chaser } from "./chasers";
import type { BottleSize } from "../types";

export const compareShops = (sources: PriceSource[], size: BottleSize, chaser: Chaser) => {
    const rows = sources.map(source => {
        const bottle = bottleOffer(source, size);
        const mixer = currentOffer(source.chasers?.[chaser.id]);
        const mixerPrice = chaser.id === "none" ? 0 : mixer?.price;
        if (!bottle || mixerPrice === undefined) return { market: source.market, total: null, vodka: 0, chaser: 0, deposit: 0 };
        const quantity = chaser.perBottle[size];
        const vodka = Math.round(bottle.price * 100);
        const chaserCost = Math.round(mixerPrice * 100) * quantity;
        const deposit = Math.round(bottle.deposit * 100) + Math.round((mixer?.deposit ?? 0) * 100) * quantity;
        return { market: source.market, total: vodka + chaserCost + deposit, vodka, chaser: chaserCost, deposit };
    });
    const totals = rows.flatMap(row => row.total === null ? [] : [row.total]);
    return { rows, cheapest: totals.length ? Math.min(...totals) : null, maximum: Math.max(1, ...totals) };
};
