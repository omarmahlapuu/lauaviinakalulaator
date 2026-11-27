import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, DoorOpen, Eye, EyeOff, Footprints, Hand, LoaderCircle, Pause, Play, Recycle, RotateCcw, Swords, Timer, Trophy, Volume2, VolumeX, Wine } from "lucide-react";
import type { SneakyScene } from "../game/sneakyScene";
import type { SneakySnapshot } from "../game/sneakyRound";
import { readSneakyBest, saveSneakyBest } from "../game/sneakyScores";
import { useGameSession } from "../hooks/useGameSession";
import GameScoreControls from "./GameScoreControls";
import Leaderboard from "./Leaderboard";

const initial: SneakySnapshot = { phase: "ready", gaze: "away", cue: "head", seconds: 45, score: 0, progress: 0, tilt: 0, holding: false, dodges: 0, tension: 0 };
export default function SneakySipGame({ onClose, onNinja, onTara }: { onClose: () => void; onNinja: () => void; onTara?: () => void }) {
    const root = useRef<HTMLElement>(null), mount = useRef<HTMLDivElement>(null), primary = useRef<HTMLButtonElement>(null), holdButton = useRef<HTMLButtonElement>(null);
    const api = useRef<SneakyScene | null>(null), sources = useRef(new Set<string>());
    const [state, setState] = useState(initial), [best, setBest] = useState(readSneakyBest);
    const [loading, setLoading] = useState(true), [error, setError] = useState(""), [attempt, setAttempt] = useState(0), [muted, setMuted] = useState(false);
    const session = useGameSession("sneaky");
    const { finish } = session;
    const [boardOpen, setBoardOpen] = useState(false);
    useEffect(() => {
        if (state.phase === "caught" || state.phase === "over") finish({ score: state.score, bestCombo: 0, durationMs: api.current?.durationMs || 0, mistakes: state.phase === "caught" ? 1 : 0, reason: state.phase === "caught" ? "caught" : "time", dodges: state.dodges });
    }, [state, finish]);
    const release = useCallback(() => { sources.current.clear(); api.current?.hold(false); }, []);
    const changeHold = (source: string, active: boolean) => {
        if (active) sources.current.add(source); else sources.current.delete(source);
        api.current?.hold(sources.current.size > 0);
    };
    useEffect(() => {
        const controller = new AbortController(); let scene: SneakyScene | undefined;
        setLoading(true); setError(""); setState(initial);
        void import("../game/sneakyScene").then(module => module.createSneakyScene(mount.current!, setState, controller.signal)).then(value => {
            scene = value;
            if (controller.signal.aborted) { value.dispose(); return; }
            api.current = value; setLoading(false);
        }).catch(reason => { if (!controller.signal.aborted) { setError(reason instanceof Error ? reason.message : "Mängu ei saanud laadida."); setLoading(false); } });
        return () => { controller.abort(); api.current = null; scene?.dispose(); };
    }, [attempt]);
    useEffect(() => { api.current?.mute(muted); }, [muted, loading]);
    useEffect(() => {
        if (state.phase === "caught" || state.phase === "over") setBest(saveSneakyBest(state.score));
        if (state.phase !== "running") sources.current.clear();
        if (state.phase !== "running" && !loading) primary.current?.focus({ preventScroll: true });
    }, [state.phase, state.score, loading]);
    useEffect(() => {
        const overflow = document.documentElement.style.overflowY;
        document.documentElement.style.overflowY = "hidden";
        const blur = () => { release(); api.current?.pause(); };
        const keydown = (event: KeyboardEvent) => {
            if (event.key === "Escape") { event.preventDefault(); release(); if (boardOpen) setBoardOpen(false); else if (state.phase === "running") api.current?.pause(); else onClose(); return; }
            if (event.code === "Space" && state.phase === "running" && (event.target === holdButton.current || !(event.target instanceof HTMLElement && event.target.closest("button,a,input,select")))) {
                event.preventDefault(); if (!event.repeat) { sources.current.add("keyboard"); api.current?.hold(true); }
            }
            if (event.key === "Tab" && root.current) {
                const controls = Array.from(root.current.querySelectorAll<HTMLElement>("button:not(:disabled),input:not(:disabled),a[href]")).filter(element => element.getClientRects().length);
                const first = controls[0], last = controls[controls.length - 1];
                if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
                else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
            }
        };
        const keyup = (event: KeyboardEvent) => {
            if (event.code !== "Space") return;
            sources.current.delete("keyboard"); api.current?.hold(sources.current.size > 0);
        };
        window.addEventListener("blur", blur); document.addEventListener("keydown", keydown); document.addEventListener("keyup", keyup);
        return () => { release(); document.documentElement.style.overflowY = overflow; window.removeEventListener("blur", blur); document.removeEventListener("keydown", keydown); document.removeEventListener("keyup", keyup); };
    }, [onClose, release, state.phase, boardOpen]);
    const start = () => { release(); void session.start(() => { api.current?.start(); requestAnimationFrame(() => holdButton.current?.focus({ preventScroll: true })); }); };
    const resume = () => { release(); api.current?.resume(); requestAnimationFrame(() => holdButton.current?.focus({ preventScroll: true })); };
    const playing = state.phase === "running", result = state.phase === "caught" || state.phase === "over";
    const cue = state.gaze === "watching" ? "TA VAATAB!" : state.gaze === "warning" ? state.cue === "steps" ? "Sammud…" : state.cue === "door" ? "Ukselink liigub…" : "Ta pöördub…" : "Ta ei vaata.";
    const CueIcon = state.gaze === "watching" ? Eye : state.gaze === "warning" ? state.cue === "steps" ? Footprints : state.cue === "door" ? DoorOpen : Eye : EyeOff;
    return <section ref={root} className="sneaky-shell" role="dialog" aria-modal="true" aria-labelledby="sneaky-title" data-phase={state.phase} data-gaze={state.gaze}>
        <header className="sneaky-header">
            <button className="ninja-icon" type="button" onClick={onClose} aria-label="Tagasi mänguvalikusse" title="Tagasi mänguvalikusse"><ArrowLeft size={22} /></button>
            <h1 id="sneaky-title">VAHELE JÄID!</h1>
            <div className="sneaky-header-tools">
                <button className="ninja-icon" type="button" disabled={session.starting || session.saving || playing} aria-label="Ava edetabel" title="Edetabel" onClick={() => setBoardOpen(true)}><Trophy size={20} /></button>
                <button className="ninja-icon" type="button" disabled={loading || Boolean(error) || (!playing && state.phase !== "paused")} onClick={() => { if (playing) { release(); api.current?.pause(); } else resume(); }} aria-label={state.phase === "paused" ? "Jätka mängu" : "Peata mäng"} title={state.phase === "paused" ? "Jätka mängu" : "Peata mäng"}>{state.phase === "paused" ? <Play size={20} /> : <Pause size={20} />}</button>
                <button className="ninja-icon" type="button" onClick={() => setMuted(value => !value)} aria-pressed={muted} aria-label={muted ? "Lülita mänguhelid sisse" : "Vaigista mänguhelid"} title="Mänguhelid">{muted ? <VolumeX size={20} /> : <Volume2 size={20} />}</button>
            </div>
        </header>
        <div className="sneaky-hud">
            <div><span><Wine size={14} />LONKSU</span><output aria-live="polite">{state.score}</output></div>
            <div className={state.seconds <= 10 ? "is-urgent" : ""}><span><Timer size={14} />AEGA</span><output>{state.seconds}<small>s</small></output></div>
            <div><span><Trophy size={14} />REKORD</span><output>{best}</output></div>
            <div className="sneaky-suspicion"><span><Eye size={14} />KAHTLUS</span><div role="progressbar" aria-label="Oht vahele jääda" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(state.tension * 100)}><i style={{ transform: `scaleX(${state.tension})` }} /></div></div>
        </div>
        <div className="sneaky-stage">
            <div ref={mount} className="sneaky-world" role="img" aria-label="Elutuba. Sinu tüdruksõber istub diivanil. Pudel on sinu käes." aria-busy={loading} inert={boardOpen} />
            {playing && <div className="sneaky-cue" role="status" aria-live="assertive" key={`${state.gaze}-${state.cue}`}><CueIcon size={20} /><span>{cue}</span></div>}
            {!boardOpen && (loading || error) && <div className="sneaky-loading">{loading ? <><LoaderCircle className="ninja-loader" size={28} /><p>Teen elutoa valmis…</p></> : <><h2>OI, MIDAGI JUHTUS.</h2><p role="alert">{error}</p><button type="button" className="ninja-primary" ref={primary} onClick={() => setAttempt(value => value + 1)}><RotateCcw size={20} />Proovi uuesti</button></>}</div>}
            {!boardOpen && !loading && !error && state.phase === "ready" && <div className="sneaky-intro">
                <span className="sneaky-kicker">45 SEKUNDIT. TÄIESTI MÄRKAMATULT.</span>
                <h2>PÄRIS VAIKSELT.</h2>
                <ul className="sneaky-rules">
                    <li><Hand size={21} /><span><strong>Hoia nuppu all.</strong> Võta salaja lonks.</span></li>
                    <li><Eye size={21} /><span><strong>Ta pöördub?</strong> Lase kohe lahti.</span></li>
                    <li><Timer size={21} /><span><strong>Ära jää vahele.</strong> Mõni hoiatus on petekas.</span></li>
                </ul>
                <GameScoreControls session={session} onStart={start} />
                <button type="button" ref={primary} className="ninja-primary" disabled={session.starting || session.saving} onClick={start}>{session.starting ? <LoaderCircle size={20} className="ninja-loader" /> : <Play size={20} fill="currentColor" />}{session.starting ? "Ühendan…" : "Mängi"}</button>
                <button type="button" className="sneaky-other-game" disabled={session.starting} onClick={() => setBoardOpen(true)}><Trophy size={16} />Edetabel</button>
                <button type="button" className="sneaky-other-game" onClick={onNinja}><Swords size={16} />Ära puutu laudurit!</button>
                {onTara && <button type="button" className="sneaky-other-game" onClick={onTara}><Recycle size={16} />Taara Kuningas</button>}
            </div>}
            {!boardOpen && !loading && !error && (state.phase === "paused" || result) && <div className={`sneaky-result ${state.phase === "caught" ? "is-caught" : ""}`}>
                <span className="sneaky-kicker">{state.phase === "paused" ? "KÕIK ON KONTROLLI ALL." : state.phase === "caught" ? "NO NÜÜD ON KÕIK." : "EI MÄRGANUDKI."}</span>
                <h2>{state.phase === "paused" ? "VÄIKE PAUS." : state.phase === "caught" ? "MIS SA TEED?" : "PUHTALT PÄÄSESID!"}</h2>
                {result && <><div className="sneaky-final-score" role="status"><strong>{state.score}</strong><span>lonksu märkamatult</span></div><p className="sneaky-final-meta">{state.dodges} pilku üle elatud <span>·</span> rekord {best}</p></>}
                {result && <GameScoreControls session={session} onStart={start} />}
                <button ref={primary} type="button" className="ninja-primary" disabled={session.starting || session.saving} onClick={() => state.phase === "paused" ? resume() : start()}>{session.starting ? <LoaderCircle size={20} className="ninja-loader" /> : state.phase === "paused" ? <Play size={20} /> : <RotateCcw size={20} />}{session.starting ? "Ühendan…" : state.phase === "paused" ? "Jätka" : "Veel üks!"}</button>
                {result && <button type="button" className="sneaky-other-game" disabled={session.starting || session.saving} onClick={() => setBoardOpen(true)}><Trophy size={16} />Edetabel</button>}
                {state.phase === "paused" && <button type="button" className="sneaky-other-game" onClick={start}><RotateCcw size={16} />Alusta uuesti</button>}
                {result && <button type="button" className="sneaky-other-game" onClick={onNinja}><Swords size={16} />Ära puutu laudurit!</button>}
                {result && onTara && <button type="button" className="sneaky-other-game" onClick={onTara}><Recycle size={16} />Taara Kuningas</button>}
            </div>}
            {boardOpen && <Leaderboard game="sneaky" onClose={() => { setBoardOpen(false); requestAnimationFrame(() => primary.current?.focus()); }} />}
        </div>
        <div className="sneaky-bottom">
            <div className="sneaky-sip-progress"><span>{playing ? state.holding ? "Võtad lonksu…" : state.gaze === "watching" ? "Püsi paigal." : "Pudel peidus." : state.phase === "caught" ? "Vahele jäid!" : state.phase === "over" ? "Pääsesid!" : "Pudel peidus."}</span><progress value={state.progress} max={1} aria-label="Järgmine lonks" /></div>
            <button ref={holdButton} className="sneaky-hold" type="button" disabled={!playing || loading} aria-label="Hoia pudelit" aria-pressed={state.holding} aria-describedby="sneaky-keyboard" title="Hoia hiire, puute või tühikuga; vabasta pudeli peitmiseks"
                onPointerDown={event => { if (event.button !== 0) return; event.preventDefault(); event.currentTarget.focus({ preventScroll: true }); event.currentTarget.setPointerCapture(event.pointerId); changeHold(`pointer-${event.pointerId}`, true); }}
                onPointerUp={event => { changeHold(`pointer-${event.pointerId}`, false); if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); }}
                onPointerCancel={event => changeHold(`pointer-${event.pointerId}`, false)} onLostPointerCapture={event => changeHold(`pointer-${event.pointerId}`, false)} onContextMenu={event => event.preventDefault()}
                onBlur={release}><Hand size={22} /><span>{state.holding && state.gaze !== "away" ? "LASE LAHTI!" : "HOIA JA VÕTA LONKS"}</span></button>
            <span className="sneaky-dodges"><EyeOff size={16} />{state.dodges}<span> pilku välditud</span></span>
        </div>
        <p className="sr-only" id="sneaky-keyboard">Hoia nuppu all hiire või puudutusega. Klaviatuuril hoia tühikut. Vabasta, et pudel peita. Hoiatuse ajal lase lahti ja oota, kuni ta enam ei vaata. Mäng kestab 45 sekundit. Escape peatab mängu.</p>
    </section>;
}
