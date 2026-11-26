import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { scrapeSource } from "./lib/prices.mjs";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outputPath = resolve(projectRoot, "public/prices.json");
const configs = JSON.parse(await readFile(resolve(projectRoot, "src/data/priceSources.json"), "utf8"));
const args = process.argv.slice(2);
const chaserOnly = args.length === 1 && args[0].startsWith("--chaser=") ? args[0].slice("--chaser=".length) : undefined;
if (args.length && (!chaserOnly || !configs.some(config => config.chasers?.[chaserOnly]))) {
    throw new Error("Usage: npm run scrape:prices -- [--chaser=limpa|arctic|mahl]");
}
let previous = { sources: [] };
try { previous = JSON.parse(await readFile(outputPath, "utf8")); }
catch (error) { if (error.code !== "ENOENT") throw error; }

const scrapedAt = new Date().toISOString();
const sources = [];
let updated = 0;
for (const config of configs) {
    const old = previous.sources.find(source => source.market === config.market);
    const request = chaserOnly ? { market:config.market, products:{}, chasers:config.chasers?.[chaserOnly] ? { [chaserOnly]:config.chasers[chaserOnly] } : {} } : config;
    const fresh = await scrapeSource(request, old, { now: scrapedAt, previousScrapedAt: previous.scrapedAt });
    const source = chaserOnly ? {
        ...old, market:config.market, prices:old?.prices ?? {}, urls:old?.urls ?? config.products,
        checkedAt:old?.checkedAt ?? {}, offers:old?.offers ?? {},
        errors:{ ...old?.errors, ...fresh.errors }, chasers:{ ...old?.chasers, ...fresh.chasers },
    } : fresh;
    for (const id of Object.keys(request.chasers ?? {})) {
        if (!fresh.errors[`chaser:${id}`]) delete source.errors[`chaser:${id}`];
    }
    sources.push(source);
    for (const size of Object.keys(request.products)) {
        if (source.errors[size]) console.warn(`${config.market} ${size}L: ${source.errors[size]}${source.prices[size] ? " (kept previous price)" : ""}`);
        else { updated++; console.log(`${config.market} ${size}L: ${source.prices[size].toFixed(2)} EUR`); }
    }
    for (const id of Object.keys(request.chasers ?? {})) {
        if (source.errors[`chaser:${id}`]) console.warn(`${config.market} ${id}: ${source.errors[`chaser:${id}`]}`);
        else {
            updated++;
            const offer = source.chasers[id];
            console.log(`${config.market} ${id}: ${offer.price.toFixed(2)} EUR + ${offer.deposit.toFixed(2)} deposit${offer.discountPercent ? ` (-${offer.discountPercent}%)` : ""}`);
        }
    }
}
if (updated === 0) {
    console.error("No prices refreshed. Existing prices.json left unchanged.");
    process.exitCode = 1;
} else {
    await mkdir(dirname(outputPath), { recursive: true });
    const temporaryPath = `${outputPath}.tmp`;
    await writeFile(temporaryPath, `${JSON.stringify({ scrapedAt, sources }, null, 2)}\n`);
    await rename(temporaryPath, outputPath);
    console.log(`Updated ${updated} price(s) in public/prices.json`);
}
