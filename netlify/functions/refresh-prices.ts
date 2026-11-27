import { refreshPrices } from "../../src/server/prices/refresh";
import { priceStore } from "../../src/server/prices/store";

export default async () => {
    try { console.log("Price refresh", await refreshPrices(priceStore)); }
    catch (error) {
        // Never log the connection URI, credentials or database error details.
        console.error("Price refresh failed", error instanceof Error ? error.name : "UnknownError");
        throw new Error("Price refresh failed; check database setup and shop availability");
    }
};

// Literal required so Netlify can extract the schedule during bundling.
export const config = { schedule: "0 3,4,9,10,14,15 * * *" };
