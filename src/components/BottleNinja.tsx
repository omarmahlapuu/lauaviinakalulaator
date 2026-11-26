import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Ban, Heart, HeartCrack, LoaderCircle, Pause, Play, RotateCcw, Swords, Trophy, Volume2, VolumeX, Zap } from "lucide-react";
import type { NinjaSnapshot } from "../game/ninjaRound";
import type { NinjaFeedback, NinjaScene } from "../game/ninjaScene";
import { readNinjaBest, saveNinjaBest } from "../game/ninjaScores";

const initial:NinjaSnapshot = { phase:"ready", score:0, mistakes:0, seconds:45, combo:0, bestCombo:0, reason:null };
const compact = new Intl.NumberFormat("et-EE", { notation:"compact", maximumFractionDigits:0 });

export default function BottleNinja({ onClose }:{ onClose:() => void }) {
    const mount = useRef<HTMLDivElement>(null), root = useRef<HTMLElement>(null), primary = useRef<HTMLButtonElement>(null);
    const api = useRef<NinjaScene | null>(null);
    const [state,setState] = useState(initial), [best,setBest] = useState(readNinjaBest);
    const [loading,setLoading] = useState(true), [error,setError] = useState("");
    const [attempt,setAttempt] = useState(0), [muted,setMuted] = useState(false);
    const [feedback,setFeedback] = useState<NinjaFeedback | null>(null);
    useEffect(() => {
        const controller = new AbortController(); let scene:NinjaScene | undefined;
        setLoading(true); setError(""); setState(initial);
        void import("../game/ninjaScene").then(module => module.createNinjaScene(mount.current!, setState, setFeedback, controller.signal)).then(value => {
            scene = value;
            if (controller.signal.aborted) { value.dispose(); return; }
            api.current = value; setLoading(false);
        }).catch(reason => { if (!controller.signal.aborted) { setError(reason instanceof Error ? reason.message : "Mängu ei saanud laadida."); setLoading(false); } });
        return () => { controller.abort(); api.current = null; scene?.dispose(); };
    }, [attempt]);
    useEffect(() => { api.current?.mute(muted); }, [muted,loading]);
    useEffect(() => {
        if (state.phase === "over") setBest(saveNinjaBest(state.score));
        if (state.phase !== "running" && !loading) primary.current?.focus({ preventScroll:true });
    }, [state.phase,loading,state.score]);
    useEffect(() => {
        if (!feedback) return;
        const timer = window.setTimeout(() => setFeedback(null), 900);
        return () => clearTimeout(timer);
    }, [feedback]);
    useEffect(() => {
        const overflow = document.documentElement.style.overflowY;
        document.documentElement.style.overflowY = "hidden";
        const keydown = (event:KeyboardEvent) => {
            if (event.key === "Escape") { event.preventDefault(); if (state.phase === "running") api.current?.pause(); else onClose(); }
            if (event.key !== "Tab" || !root.current) return;
            const controls = Array.from(root.current.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")).filter(button => button.getClientRects().length);
            const first = controls[0], last = controls[controls.length-1];
            if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
            else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
        };
        document.addEventListener("keydown",keydown);
        return () => { document.documentElement.style.overflowY = overflow; document.removeEventListener("keydown",keydown); };
    }, [onClose,state.phase]);
    const start = () => { setFeedback(null); api.current?.start(); };
    return <section className="ninja-shell" role="dialog" aria-modal="true" aria-labelledby="ninja-title" ref={root}>
        <header className="ninja-header">
            <button type="button" className="ninja-icon" onClick={onClose} aria-label="Tagasi kalkulaatorisse" title="Tagasi kalkulaatorisse"><ArrowLeft size={22} /></button>
            <h1 id="ninja-title">ÄRA PUUTU LAUDURIT!</h1>
            <div className="ninja-controls">
                <button type="button" className="ninja-icon" disabled={loading || Boolean(error) || state.phase === "ready" || state.phase === "over"} onClick={() => state.phase === "running" ? api.current?.pause() : api.current?.resume()} aria-label={state.phase === "paused" ? "Jätka mängu" : "Peata mäng"} title={state.phase === "paused" ? "Jätka mängu" : "Peata mäng"}>{state.phase === "paused" ? <Play size={20} /> : <Pause size={20} />}</button>
                <button type="button" className="ninja-icon" aria-pressed={muted} onClick={() => setMuted(value => !value)} aria-label={muted ? "Lülita mänguhelid sisse" : "Vaigista mänguhelid"} title="Mänguhelid">{muted ? <VolumeX size={20} /> : <Volume2 size={20} />}</button>
            </div>
        </header>
        <div className="ninja-hud">
            <div><span>PUNKTE</span><output data-ninja-score aria-live="polite" aria-atomic="true">{state.score}</output></div>
            <div className={state.seconds <= 10 ? "ninja-time-low" : ""}><span>AEGA</span><output aria-live="off">{state.seconds}<small>s</small></output></div>
            <div><span><Trophy size={13} aria-hidden="true" /> REKORD</span><output aria-live="off">{best > 9999 ? compact.format(best) : best}</output></div>
            <div><span>ELUSID</span><div className="ninja-lives" role="img" aria-label={`${3-state.mistakes} elu alles`}>{[0,1,2].map(index => <Heart key={index} size={21} className={index < 3-state.mistakes ? "alive" : "lost"} aria-hidden="true" />)}</div></div>
        </div>
        <p className="sr-only" id="ninja-rules">Lõika lendavaid pealeka pudeleid. Ära lõika Laua Viina. Iga kaotatud pealekas või tabatud viin maksab ühe elu. Kolm eksimust lõpetab mängu. Ühe kiire pühkega mitu pealekat annab kombo. Mäng kestab 45 sekundit. Klaviatuuriga vali pealekas tabulaatoriga ja lõika tühiku või Enteriga.</p>
        <div className="ninja-arena" aria-describedby="ninja-rules">
            <div className="ninja-world" ref={mount} />
            {!loading && !error && state.phase === "ready" && <div className="ninja-target-key" aria-hidden="true"><span>+10</span><span>+10</span><span>+10</span><span><Ban size={20} /></span></div>}
            {feedback && state.phase === "running" && <div key={feedback.id} className={`ninja-feedback ${feedback.danger ? "is-danger" : ""}`} role="status">{feedback.text}</div>}
            {(loading || error || state.phase !== "running") && <div className={`ninja-menu ${state.phase === "ready" && !loading && !error ? "is-ready" : ""}`}>
                {loading ? <><LoaderCircle className="ninja-loader" size={28} /><p role="status">Laen pudeleid…</p></> : error ? <><h2>OI, PUDEL KUKKUS.</h2><p role="alert">{error}</p><button type="button" className="ninja-primary" ref={primary} onClick={() => setAttempt(value => value+1)}><RotateCcw size={20} />Proovi uuesti</button></> : <>
                    <h2>{state.phase === "ready" ? "LÕIKAME!" : state.phase === "paused" ? "VÄIKE PAUS." : state.reason === "time" ? "AEG LÄBI!" : "KOLM EKSIMUST."}</h2>
                    {state.phase === "ready" && <ul className="ninja-intro-rules" aria-label="Mängureeglid">
                        <li><Swords size={22} aria-hidden="true" /><div><strong>Lõika pealekaid</strong><p>+10 punkti iga tabamuse eest.</p></div></li>
                        <li><Zap size={22} aria-hidden="true" /><div><strong>Püüa kombo</strong><p>Mitu pudelit ühe kiire tõmbega.</p></div></li>
                        <li><HeartCrack size={22} aria-hidden="true" /><div><strong>3 eksimust = mäng läbi</strong><p>Tabatud viin või kadunud pealekas võtab elu.</p></div></li>
                    </ul>}
                    {state.phase === "over" && <><div className="ninja-final-score" role="status">{state.score}<span>punkti</span></div><p className="ninja-final-combo">Parim kombo <strong>{state.bestCombo}×</strong></p></>}
                    <button type="button" className="ninja-primary" ref={primary} onClick={() => state.phase === "paused" ? api.current?.resume() : start()}>{state.phase === "over" ? <RotateCcw size={21} /> : <Play size={21} fill="currentColor" />}{state.phase === "ready" ? "Mängi" : state.phase === "paused" ? "Jätka" : "Veel üks!"}</button>
                    {state.phase === "paused" && <button type="button" className="ninja-restart" onClick={start}><RotateCcw size={16} />Alusta uuesti</button>}
                </>}
            </div>}
        </div>
    </section>;
}
