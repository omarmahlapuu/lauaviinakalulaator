// Netlify cron uses UTC. Probe both seasonal offsets, then guard in Tallinn time.
export const PRICE_CRON = "0 3,4,9,10,14,15 * * *";
const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Tallinn", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23",
});
export function priceSlot(now: Date): string | null {
    const parts = Object.fromEntries(formatter.formatToParts(now).map(part => [part.type, part.value]));
    if (!["06", "12", "17"].includes(parts.hour)) return null;
    return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}`;
}
