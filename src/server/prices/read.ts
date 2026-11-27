import fallback from "../../../public/prices.json";
import type { PriceStore } from "./refresh";

export async function readPrices(store: Pick<PriceStore, "load">) {
    try {
        const snapshot = await store.load();
        if (snapshot && Array.isArray(snapshot.sources) && typeof snapshot.scrapedAt === "string") return { ...snapshot, source: "database" as const };
    } catch (error) { console.warn("Saved prices unavailable", error instanceof Error ? error.name : "UnknownError"); }
    return { ...fallback, source: "fallback" as const };
}
