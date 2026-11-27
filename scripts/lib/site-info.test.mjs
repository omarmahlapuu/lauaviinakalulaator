import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
test("one compact server-rendered page replaces the two long information pages", () => {
    const about = read("src/app/about/page.tsx"), layout = read("src/components/InfoLayout.tsx");
    assert.match(about, /export const metadata/); assert.match(about, /<InfoLayout>/);
    assert.doesNotMatch(about, /use client|scoreStore|priceStore|DATABASE_URL|<table/);
    assert.equal((about.match(/<section /g) || []).length, 2);
    assert.doesNotMatch(layout, /info-index|Selle lehe sisu/);
    assert.match(layout, /Liigu sisuni/); assert.match(layout, /Tagasi kalkulaatorisse/);
    assert.match(read("src/app/privacy/page.tsx"), /redirect\("\/about#privaatsus"\)/);
});
test("unofficial personal-project notice stays visible and the footer uses one information link", () => {
    const app = read("src/App.tsx"), about = read("src/app/about/page.tsx");
    assert(app.includes("Mitteametlik isiklik projekt. Ei ole seotud Livikoga."));
    assert(app.includes('href="/about">Projektist ja privaatsus'));
    assert.match(about, /ei halda, sponsoreeri ega toeta/); assert.match(about, /Kaubamärgid kuuluvad/);
});
test("short privacy copy retains public scores and browser storage details", () => {
    const privacy = read("src/app/about/page.tsx"), api = read("src/server/gameApi.ts");
    assert(privacy.includes("365 päeva")); assert(api.includes("maxAge: 365 * 86400"));
    for (const fact of ["Tühja hüüdnimega", "edetabelis avalikud", "kohalik salvestus", "pseudonüümse mängija tunnuse"])
        assert(privacy.includes(fact), fact);
    assert.doesNotMatch(privacy, /Veebi majutab|Privaatsusteave on täiendamisel/);
    assert.doesNotMatch(privacy, /mailto:|contact@example|Täielikult GDPR/);
});
test("privacy link remains available before all three games submit named results", () => {
    const controls = read("src/components/GameScoreControls.tsx");
    assert(controls.includes("Hüüdnimi ja tulemus on avalikud."));
    assert(controls.includes('href="/privacy"')); assert(controls.includes('target="_blank"'));
    for (const file of ["BottleNinja", "SneakySipGame", "TaaraGame"]) {
        const source = read(`src/components/${file}.tsx`);
        assert(source.includes("<GameScoreControls")); assert(source.includes("a[href]"));
    }
});
test("shared production layout loads one Cloudflare beacon and privacy copy discloses it", () => {
    const layout = read("src/app/layout.tsx"), privacy = read("src/app/about/page.tsx");
    assert.match(layout, /import Script from "next\/script"/);
    assert.match(layout, /process\.env\.NODE_ENV === "production"/);
    assert.equal((layout.match(/static\.cloudflareinsights\.com\/beacon\.min\.js/g) || []).length, 1);
    assert.match(layout, /strategy="afterInteractive"/);
    assert.match(layout, /type="module"/);
    assert.match(layout, /data-cf-beacon='\{"token":"4f5c5c5e00e24c15ba99dad84a7b492b"\}'/);
    assert.match(privacy, /Cloudflare Web Analytics/);
    assert.doesNotMatch(privacy, /eraldi külastusanalüütikat rakenduses pole/);
});
