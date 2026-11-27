import { useCallback, useEffect, useRef, useState } from "react";
import type { GameId } from "../types";
import type { ScoreSubmission } from "../game/gameResults";
import { gameRequest, readNickname, rememberNickname } from "../game/leaderboardClient";

/** One online session per mounted game; local play stays available without a backend. */
export function useGameSession(game: GameId) {
    const [nickname, setNickname] = useState(readNickname), [starting, setStarting] = useState(false), [saving, setSaving] = useState(false);
    const [status, setStatus] = useState(""), [saveFailed, setSaveFailed] = useState(false);
    const mounted = useRef(false), startBusy = useRef(false), saveBusy = useRef(false), submitted = useRef(false);
    const ticket = useRef<string | null>(null), startRequest = useRef<AbortController | null>(null);
    const pending = useRef<(ScoreSubmission & { token: string; game: GameId }) | null>(null);
    useEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; startRequest.current?.abort(); };
    }, []);
    const retrySave = useCallback(async () => {
        if (!pending.current || saveBusy.current) return;
        saveBusy.current = true; setSaving(true); setSaveFailed(false); setStatus("Salvestan tulemust…");
        try {
            await gameRequest("games/finish", pending.current);
            if (mounted.current) { pending.current = null; setStatus("Tulemus salvestatud."); }
        } catch (reason) {
            if (mounted.current) { setSaveFailed(true); setStatus(reason instanceof Error ? reason.message : "Tulemust ei saanud salvestada."); }
        } finally { saveBusy.current = false; if (mounted.current) setSaving(false); }
    }, []);
    const finish = useCallback((result: ScoreSubmission) => {
        // Release/resize events can re-emit the previous result while a replay ticket loads.
        if (submitted.current || startBusy.current || !ticket.current) return;
        submitted.current = true;
        pending.current = { ...result, game, token: ticket.current };
        void retrySave();
    }, [game, retrySave]);
    const start = async (onStart: () => void) => {
        if (startBusy.current || saveBusy.current) return;
        const name = nickname.normalize("NFKC").trim().replace(/\s+/g, " ");
        if (name && !/^[\p{L}\p{N} _.-]{2,20}$/u.test(name)) { setStatus("Hüüdnimi peab olema 2–20 tähte või numbrit."); return; }
        startBusy.current = true; setStarting(true); setStatus(""); setSaveFailed(false);
        ticket.current = null; pending.current = null; submitted.current = false; rememberNickname(name); setNickname(name);
        const controller = new AbortController(); startRequest.current = controller;
        const timeout = window.setTimeout(() => controller.abort(), 10_000);
        if (name) {
            try {
                const data = await gameRequest<{ token: string }>("games", { nickname: name, game }, controller.signal);
                ticket.current = data.token;
            } catch (reason) {
                if (mounted.current) setStatus(reason instanceof Error && !["AbortError", "TimeoutError"].includes(reason.name) ? reason.message : "Võrguühenduseta mäng: rekord jääb sellesse brauserisse.");
            }
        } else setStatus("Nimeta mäng: rekord jääb sellesse brauserisse.");
        clearTimeout(timeout);
        try {
            if (mounted.current) onStart();
        } finally {
            startBusy.current = false;
            if (mounted.current) setStarting(false);
        }
    };
    return { nickname, setNickname: (value: string) => { setNickname(value); setStatus(""); }, starting, saving, status, saveFailed, start, finish, retrySave };
}
