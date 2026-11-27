import { refreshPrices } from "../../src/server/prices/refresh";
import { priceStore } from "../../src/server/prices/store";

// Netlify's filename event convention verifies platform signatures before invocation.
export default async (request: Request) => {
    const { payload } = await request.json();
    if (payload?.context !== "production") {
        console.log("Deployment price refresh", { status: "skipped-non-production" });
        return;
    }
    try {
        console.log("Deployment price refresh", await refreshPrices(priceStore, { trigger: "deployment" }));
    } catch (error) {
        console.error("Deployment price refresh failed", error instanceof Error ? error.name : "UnknownError");
        throw new Error("Deployment price refresh failed; check database setup and shop availability");
    }
};
