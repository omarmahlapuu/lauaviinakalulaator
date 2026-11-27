import { scrapeSource } from "../../../scripts/lib/prices.mjs";
import configs from "../../data/priceSources.json";
import fallback from "../../../public/prices.json";
import { priceSlot } from "./schedule";

export type Snapshot = typeof fallback;
export type RefreshStatus = "ok" | "partial" | "failed";
export interface PriceStore {
    load(): Promise<Snapshot | null>;
    claim(slot: string | null, token: string): Promise<{ snapshot: Snapshot | null } | null>;
    finish(slot: string | null, token: string, snapshot: Snapshot | null, status: RefreshStatus): Promise<boolean>;
}

export async function refreshPrices(store: PriceStore, { now = new Date(), token = crypto.randomUUID(), fetchImpl = fetch, trigger = "schedule" }: { now?: Date; token?: string; fetchImpl?: typeof fetch; trigger?: "schedule" | "deployment" } = {}) {
    // Deployment refreshes share the lease but never consume a scheduled slot.
    const slot = trigger === "deployment" ? null : priceSlot(now);
    if (!slot && trigger === "schedule") return { status: "not-due" as const };
    const lease = await store.claim(slot, token);
    if (!lease) return { status: "already-claimed" as const };
    const previous = lease.snapshot ?? fallback;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 19_000);
    try {
        const scrapedAt = now.toISOString();
        const sources = await Promise.all(configs.map(config => scrapeSource(config, previous.sources.find(source => source.market === config.market), {
            fetchImpl, now: scrapedAt, previousScrapedAt: previous.scrapedAt,
            concurrency: 3, timeoutMs: 8_000, signal: controller.signal,
        })));
        const total = configs.reduce((count, config) => count + Object.keys(config.products).length + Object.keys(config.chasers).length, 0);
        const failed = sources.reduce((count, source) => count + Object.keys(source.errors).length, 0);
        const updated = total - failed;
        const status: RefreshStatus = !updated ? "failed" : failed ? "partial" : "ok";
        // A total outage leaves the persisted snapshot and its dates untouched.
        const snapshot = updated ? { scrapedAt, sources } as Snapshot : null;
        if (!await store.finish(slot, token, snapshot, status)) throw new Error("Price refresh lease lost");
        return { status, updated, failed, slot };
    } catch (error) {
        await store.finish(slot, token, null, "failed").catch(() => {});
        throw error;
    } finally { clearTimeout(timer); }
}
