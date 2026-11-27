import { useEffect, useState } from "react";
import { parseSnapshot } from "../data/pricing";
import backup from "../../public/prices.json";

export function usePriceSources() {
    const [sources, setSources] = useState(() => parseSnapshot(backup)), [loading, setLoading] = useState(true), [fallback, setFallback] = useState(true);
    useEffect(() => {
        let active = true, busy = false, lastRequest = 0;
        let acceptedAt = Date.parse(backup.scrapedAt);
        let controller: AbortController | undefined;
        const refresh = async () => {
            if (busy || document.hidden) return;
            busy = true; lastRequest = Date.now(); controller = new AbortController();
            const timeout = window.setTimeout(() => controller?.abort(), 8_000);
            try {
                const response = await fetch("/api/prices", { signal: controller.signal, cache: "no-store" });
                if (!response.ok) throw new Error("Saved prices unavailable");
                const payload = await response.json();
                if (active) {
                    if (Date.parse(payload.scrapedAt) >= acceptedAt) {
                        setSources(parseSnapshot(payload)); acceptedAt = Date.parse(payload.scrapedAt);
                    }
                    setFallback(payload.source === "fallback");
                }
            } catch {
                if (active) setFallback(true);
            } finally { clearTimeout(timeout); busy = false; if (active) setLoading(false); }
        };
        void refresh();
        const timer = window.setInterval(() => void refresh(), 5 * 60_000);
        const visible = () => { if (!document.hidden && Date.now() - lastRequest > 60_000) void refresh(); };
        document.addEventListener("visibilitychange", visible);
        return () => { active = false; controller?.abort(); clearInterval(timer); document.removeEventListener("visibilitychange", visible); };
    }, []);
    return { sources, loading, fallback };
}
