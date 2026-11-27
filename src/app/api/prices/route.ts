import { readPrices } from "../../../server/prices/read";
import { priceStore } from "../../../server/prices/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET() {
    return Response.json(await readPrices(priceStore), { headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}
