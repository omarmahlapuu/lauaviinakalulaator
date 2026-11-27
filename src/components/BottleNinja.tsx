import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Ban, EyeOff, Heart, HeartCrack, LoaderCircle, Pause, Play, Recycle, RotateCcw, Swords, Trophy, Volume2, VolumeX, Zap } from "lucide-react";
import { initialNinjaSnapshot } from "../game/ninjaRound";
import { NINJA_RULES_VERSION } from "../game/ninjaLevels";
import type { NinjaFeedback, NinjaScene } from "../game/ninjaScene";
import { readNinjaBest, saveNinjaBest } from "../game/ninjaScores";
import Leaderboard from "./Leaderboard";
import GameScoreControls from "./GameScoreControls";
import { useGameSession } from "../hooks/useGameSession";

const initial = initialNinjaSnapshot();
const compact = new Intl.NumberFormat("et-EE", { notation:"compact", maximumFractionDigits:0 });

export default function BottleNinja({ onClose, onSneaky, onTara }:{ onClose:() => void; onSneaky?: () => void; onTara?: () => void }) {
    const mount = useRef<HTMLDivElement>(null), root = useRef<HTMLElement>(null), primary = useRef<HTMLButtonElement>(null);
    const api = useRef<NinjaScene | null>(null);
    const [state,setState] = useState(initial), [best,setBest] = useState(readNinjaBest);
    const [loading,setLoading] = useState(true), [error,setError] = useState("");
    const [attempt,setAttempt] = useState(0), [muted,setMuted] = useState(false);
    const [feedback,setFeedback] = useState<NinjaFeedback | null>(null);
    const session = useGameSession("ninja");
    const { starting, saving: isSaving, finish } = session;
    const [boardOpen, setBoardOpen] = useState(false);
    useEffect(() => {
        if (state.phase === "over" && state.reason) finish({ rules:NINJA_RULES_VERSION, level:state.level, wave:state.wave, cut:state.cut, launched:state.launched, score: state.score, bestCombo: state.bestCombo, mistakes: state.mistakes, reason: state.reason, durationMs: api.current?.durationMs || 0 });
    }, [state, finish]);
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
            if (event.key === "Escape") { event.preventDefault(); if (boardOpen) setBoardOpen(false); else if (state.phase === "running") api.current?.pause(); else onClose(); }
            if (event.key !== "Tab" || !root.current) return;
            const controls = Array.from(root.current.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled), a[href]")).filter(button => button.getClientRects().length);
            const first = controls[0], last = controls[controls.length-1];
            if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
            else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
        };
        document.addEventListener("keydown",keydown);
        return () => { document.documentElement.style.overflowY = overflow; document.removeEventListener("keydown",keydown); };
    }, [onClose,state.phase,boardOpen]);
    const start = () => session.start(() => { setFeedback(null); api.current?.start(); });
    return <section className="ninja-shell" role="dialog" aria-modal="true" aria-labelledby="ninja-title" ref={root}>
        <header className="ninja-header">
            <button type="button" className="ninja-icon" onClick={onClose} aria-label="Tagasi mänguvalikusse" title="Tagasi mänguvalikusse"><ArrowLeft size={22} /></button>
            <h1 id="ninja-title">ÄRA PUUTU LAUDURIT!</h1>
            <div className="ninja-controls">
                {onSneaky && <button type="button" className="ninja-icon" disabled={state.phase === "running" || starting} onClick={onSneaky} aria-label="Mängi: Vahele jäid!" title="Vahele jäid!"><EyeOff size={20} /></button>}
                <button type="button" className="ninja-icon" disabled={starting || isSaving || state.phase === "running"} aria-label="Ava edetabel" title="Edetabel" onClick={() => setBoardOpen(true)}><Trophy size={20} /></button>
                <button type="button" className="ninja-icon" disabled={loading || Boolean(error) || state.phase === "ready" || state.phase === "over"} onClick={() => state.phase === "running" ? api.current?.pause() : api.current?.resume()} aria-label={state.phase === "paused" ? "Jätka mängu" : "Peata mäng"} title={state.phase === "paused" ? "Jätka mängu" : "Peata mäng"}>{state.phase === "paused" ? <Play size={20} /> : <Pause size={20} />}</button>
                <button type="button" className="ninja-icon" aria-pressed={muted} onClick={() => setMuted(value => !value)} aria-label={muted ? "Lülita mänguhelid sisse" : "Vaigista mänguhelid"} title="Mänguhelid">{muted ? <VolumeX size={20} /> : <Volume2 size={20} />}</button>
            </div>
        </header>
        <div className="ninja-hud">
            <div><span>PUNKTE</span><output data-ninja-score aria-live="polite" aria-atomic="true" aria-label={`${state.score} punkti`}>{state.score>99999?compact.format(state.score):state.score}</output></div>
            <div><span>TASE {state.level}</span><output aria-label={`${state.wave} lainet ${state.waves}-st`}>{state.wave}<small>/{state.waves}</small></output></div>
            <div><span><Trophy size={13} aria-hidden="true" /> REKORD</span><output aria-live="off">{best > 9999 ? compact.format(best) : best}</output></div>
            <div><span>ELUSID</span><div className="ninja-lives" role="img" aria-label={`${3-state.mistakes} elu alles`}>{[0,1,2].map(index => <Heart key={index} size={21} className={index < 3-state.mistakes ? "alive" : "lost"} aria-hidden="true" />)}</div></div>
        </div>
        <p className="sr-only" id="ninja-rules">Lõika lendavaid pealeka pudeleid. Ära lõika Laua Viina. Iga kaotatud pealekas või tabatud viin maksab ühe elu. Kolm eksimust lõpetab mängu. Ühe kiire pühkega mitu pealekat annab kombo. Tasemed jätkuvad lõputult, vahel on lühike paus. Klaviatuuriga vali pealekas tabulaatoriga ja lõika tühiku või Enteriga.</p>
        <div className="ninja-arena" aria-describedby="ninja-rules">
            <progress className="ninja-level-progress" value={state.wave} max={state.waves} aria-label={`Taseme ${state.level} lained`} />
            <div className="ninja-world" ref={mount} inert={boardOpen} />
            {!boardOpen && state.phase === "running" && state.stage === "break" && <div className="ninja-level-banner" role="status"><span>TASE {state.level} LÄBITUD</span><strong>TASE {state.level+1}</strong><small>{state.breakSeconds}</small></div>}
            {!loading && !error && state.phase === "ready" && <div className="ninja-target-key" aria-hidden="true"><span>+10</span><span>+10</span><span>+10</span><span><Ban size={20} /></span></div>}
            {feedback && state.phase === "running" && <div key={feedback.id} className={`ninja-feedback ${feedback.danger ? "is-danger" : ""}`} role="status">{feedback.text}</div>}
            {!boardOpen && (loading || error || state.phase !== "running") && <div className={`ninja-menu ${state.phase === "ready" && !loading && !error ? "is-ready" : ""}`}>
                {loading ? <><LoaderCircle className="ninja-loader" size={28} /><p role="status">Laen pudeleid…</p></> : error ? <><h2>OI, PUDEL KUKKUS.</h2><p role="alert">{error}</p><button type="button" className="ninja-primary" ref={primary} onClick={() => setAttempt(value => value+1)}><RotateCcw size={20} />Proovi uuesti</button></> : <>
                    <h2>{state.phase === "ready" ? "LÕIKAME!" : state.phase === "paused" ? "VÄIKE PAUS." : "KOLM EKSIMUST."}</h2>
                    {state.phase === "ready" && <ul className="ninja-intro-rules" aria-label="Mängureeglid">
                        <li><Swords size={22} aria-hidden="true" /><div><strong>Lõika pealekaid</strong><p>+10 punkti iga tabamuse eest.</p></div></li>
                        <li><Zap size={22} aria-hidden="true" /><div><strong>Püüa kombo</strong><p>Mitu pudelit ühe kiire tõmbega.</p></div></li>
                        <li><Swords size={22} aria-hidden="true" /><div><strong>Lõputult tasemeid</strong><p>Esimene tase soojenduseks. Edasi läheb pöörasemaks.</p></div></li>
                        <li><HeartCrack size={22} aria-hidden="true" /><div><strong>3 eksimust = mäng läbi</strong><p>Tabatud viin või kadunud pealekas võtab elu.</p></div></li>
                    </ul>}
                    {state.phase === "over" && <><div className="ninja-final-score" role="status">{state.score}<span>punkti</span></div><p className="ninja-final-combo">Tase {state.level} · Parim kombo <strong>{state.bestCombo}×</strong></p></>}
                    <GameScoreControls session={session} onStart={() => void start()} showNickname={state.phase === "ready" || state.phase === "over"} />
                    <button type="button" className="ninja-primary" ref={primary} disabled={starting || isSaving} onClick={() => state.phase === "paused" ? api.current?.resume() : void start()}>{starting ? <LoaderCircle size={21} className="ninja-loader" /> : state.phase === "over" ? <RotateCcw size={21} /> : <Play size={21} fill="currentColor" />}{starting ? "Ühendan…" : state.phase === "ready" ? "Mängi" : state.phase === "paused" ? "Jätka" : "Veel üks!"}</button>
                    {(state.phase === "ready" || state.phase === "over") && <button className="ninja-board-link" type="button" disabled={starting || isSaving} onClick={() => setBoardOpen(true)}><Trophy size={16} />Edetabel</button>}
                    {(state.phase === "ready" || state.phase === "over") && onTara && <button className="ninja-board-link" type="button" onClick={onTara}><Recycle size={16} />Taara Kuningas</button>}
                    {state.phase === "paused" && <button type="button" className="ninja-restart" onClick={start}><RotateCcw size={16} />Alusta uuesti</button>}
                </>}
            </div>}
            {boardOpen && <Leaderboard game="ninja" onClose={() => { setBoardOpen(false); requestAnimationFrame(() => primary.current?.focus()); }} />}
        </div>
    </section>;
}
