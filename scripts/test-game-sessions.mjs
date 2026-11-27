import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

// Opt-in browser regression; all HTTP requests are mocked, with no database access.
const require = createRequire(import.meta.url);
const { build } = require(require.resolve("esbuild", { paths: [require.resolve("tsx")] }));
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : "playwright");
const { outputFiles } = await build({
    stdin: { contents: `
        import React, { useEffect, useState } from "react";
        import { createRoot } from "react-dom/client";
        import { useGameSession } from "./src/hooks/useGameSession";
        function Game() {
            const session = useGameSession(new URLSearchParams(location.search).get("game"));
            const [state, setState] = useState({ phase: "ready", score: 0 });
            useEffect(() => {
                if (state.phase === "over") session.finish({ score: state.score, bestCombo: 0, durationMs: 4200, mistakes: 1, reason: "caught", dodges: 0 });
            }, [state, session.finish]);
            const start = () => {
                // A release/resize can re-emit the old terminal state before the new ticket arrives.
                setState(previous => ({ ...previous }));
                void session.start(() => setState({ phase: "running", score: 0 }));
            };
            return <main data-phase={state.phase}>
                <input aria-label="Nickname" value={session.nickname} onChange={e => session.setNickname(e.target.value)} />
                <button onClick={start} disabled={session.starting || session.saving}>Start</button>
                <button onClick={() => setState({ phase: "over", score: Number(document.querySelector("#score").value) })} disabled={state.phase !== "running"}>Finish</button>
                <input id="score" aria-label="Score" defaultValue="2" />
                <button onClick={() => setState(previous => ({ ...previous }))}>Reemit</button>
                <button onClick={() => void session.retrySave()} disabled={!session.saveFailed}>Retry</button>
                <output>{session.status}</output>
            </main>;
        }
        createRoot(document.querySelector("#root")).render(<React.StrictMode><Game /></React.StrictMode>);
    `, resolveDir: fileURLToPath(new URL("../", import.meta.url)), loader: "tsx" },
    bundle: true, platform: "browser", format: "iife", write: false,
});
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || undefined, headless: true });
try {
    for (const game of ["ninja", "sneaky", "tara"]) {
        const page = await browser.newPage(), starts = [], finishes = [], errors = [];
        let failNextSave = false;
        page.on("pageerror", error => errors.push(error.message));
        await page.route("http://session.test/**", async route => {
            const request = route.request(), url = new URL(request.url());
            if (url.pathname === "/api/games") {
                const data = request.postDataJSON(), token = `${game}-${starts.length + 1}`;
                starts.push({ ...data, token });
                await new Promise(resolve => setTimeout(resolve, starts.length === 2 ? 150 : 0));
                return route.fulfill({ json: { token } });
            }
            if (url.pathname === "/api/games/finish") {
                finishes.push(request.postDataJSON());
                if (failNextSave) { failNextSave = false; return route.fulfill({ status: 503, json: { error: "Test save failure" } }); }
                return route.fulfill({ json: { saved: true, duplicate: false } });
            }
            return route.fulfill({ contentType: "text/html", body: '<div id="root"></div>' });
        });
        await page.goto(`http://session.test/?game=${game}`);
        await page.addScriptTag({ content: outputFiles[0].text });
        await page.getByLabel("Nickname", { exact: true }).fill("Replay Test");
        for (const [index, score] of [2, 4, 7].entries()) {
            await page.getByRole("button", { name: "Start", exact: true }).click();
            await page.waitForFunction(() => document.querySelector("main")?.dataset.phase === "running");
            await page.getByLabel("Score", { exact: true }).fill(String(score));
            await page.getByRole("button", { name: "Finish", exact: true }).click();
            try {
                await page.waitForFunction(() => document.querySelector("output")?.textContent === "Tulemus salvestatud.", null, { timeout: 3000 });
            } catch (error) {
                throw new Error(`${game}, round ${index + 1}: ${starts.length} tickets issued but ${finishes.length} finishes sent; status=${await page.locator("output").textContent()}`, { cause: error });
            }
            await page.getByRole("button", { name: "Reemit", exact: true }).click();
            await page.waitForTimeout(40);
            assert.equal(finishes.length, index + 1, `${game}: every replay saves once`);
            assert.equal(finishes[index].token, starts[index].token);
            assert.equal(finishes[index].score, score);
        }
        failNextSave = true;
        await page.getByRole("button", { name: "Start", exact: true }).click();
        await page.waitForFunction(() => document.querySelector("main")?.dataset.phase === "running");
        await page.getByRole("button", { name: "Finish", exact: true }).click();
        await page.getByRole("button", { name: "Retry", exact: true }).click();
        await page.waitForFunction(() => document.querySelector("output")?.textContent === "Tulemus salvestatud.");
        assert.equal(finishes.length, 5); assert.deepEqual(finishes[3], finishes[4], "retry reuses its own ticket and result");
        assert.equal(new Set(starts.map(start => start.token)).size, 4);
        assert.deepEqual(errors, []);
        console.log(`${game}: three replays, duplicate terminal events, and retry passed`);
        await page.close();
    }
} finally { await browser.close(); }
