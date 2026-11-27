import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, DoorOpen, Eye, EyeOff, Footprints, Hand, LoaderCircle, Pause, Play, Recycle, RotateCcw, Swords, Timer, Trophy, Volume2, VolumeX, Wine } from "lucide-react";
import type { SneakyScene, SneakyViewState } from "../game/sneakyScene";
import { initialSneakySnapshot } from "../game/sneakyRound";
import { SNEAKY_CAMPAIGN_VERSION, SNEAKY_LEVELS, SNEAKY_WARNINGS } from "../game/sneakyLevels";
import { readSneakyBest, saveSneakyBest } from "../game/sneakyScores";
import { useGameSession } from "../hooks/useGameSession";
import GameScoreControls from "./GameScoreControls";
import Leaderboard from "./Leaderboard";

const initial: SneakyViewState = { ...initialSneakySnapshot(), reactionPlaying: false, entering: false };
export default function SneakySipGame({ onClose, onNinja, onTara }: { onClose: () => void; onNinja: () => void; onTara?: () => void }) {
    const root = useRef<HTMLElement>(null), mount = useRef<HTMLDivElement>(null), primary = useRef<HTMLButtonElement>(null), holdButton = useRef<HTMLButtonElement>(null);
    const api = useRef<SneakyScene | null>(null), sources = useRef(new Set<string>());
    const [state, setState] = useState(initial), [best, setBest] = useState(readSneakyBest);
    const [loading, setLoading] = useState(true), [error, setError] = useState(""), [attempt, setAttempt] = useState(0), [muted, setMuted] = useState(false);
    const session = useGameSession("sneaky");
    const { finish } = session;
    const [boardOpen, setBoardOpen] = useState(false);
    useEffect(() => {
        if (state.phase === "caught" || state.phase === "over") finish({ score: state.score, bestCombo: 0, durationMs: api.current?.durationMs || 0, mistakes: state.phase === "caught" ? 1 : 0, reason: state.phase === "caught" ? "caught" : state.completed === SNEAKY_LEVELS.length ? "complete" : "time", dodges: state.dodges, campaign: SNEAKY_CAMPAIGN_VERSION, level: state.level, completed: state.completed, levelScores: state.levelScores });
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
        if (state.phase !== "running" && !loading && !state.reactionPlaying) primary.current?.focus({ preventScroll: true });
    }, [state.phase, state.score, state.reactionPlaying, loading]);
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
    const playing = state.phase === "running", result = !state.reactionPlaying && (state.phase === "caught" || state.phase === "over");
    const level = SNEAKY_LEVELS[state.level], next = SNEAKY_LEVELS[state.level + 1], won = state.completed === SNEAKY_LEVELS.length;
    const cue = state.gaze === "watching" ? "TA VAATAB!" : state.gaze === "warning" ? SNEAKY_WARNINGS[level.id][state.cue] : "Ta ei vaata.";
    const CueIcon = state.gaze === "watching" ? Eye : state.gaze === "warning" ? state.cue === "steps" ? Footprints : state.cue === "door" ? DoorOpen : Eye : EyeOff;
    return <section ref={root} className="sneaky-shell" role="dialog" aria-modal="true" aria-labelledby="sneaky-title" data-phase={state.phase} data-gaze={state.gaze} data-reacting={state.reactionPlaying}>
        <header className="sneaky-header">
            <button className="ninja-icon" type="button" onClick={onClose} aria-label="Tagasi mänguvalikusse" title="Tagasi mänguvalikusse"><ArrowLeft size={22} /></button>
            <h1 id="sneaky-title">VAHELE JÄID!</h1>
            <div className="sneaky-header-tools">
                <button className="ninja-icon" type="button" disabled={session.starting || session.saving || playing || state.reactionPlaying} aria-label="Ava edetabel" title="Edetabel" onClick={() => setBoardOpen(true)}><Trophy size={20} /></button>
                <button className="ninja-icon" type="button" disabled={loading || Boolean(error) || (!playing && state.phase !== "paused")} onClick={() => { if (playing) { release(); api.current?.pause(); } else resume(); }} aria-label={state.phase === "paused" ? "Jätka mängu" : "Peata mäng"} title={state.phase === "paused" ? "Jätka mängu" : "Peata mäng"}>{state.phase === "paused" ? <Play size={20} /> : <Pause size={20} />}</button>
                <button className="ninja-icon" type="button" onClick={() => setMuted(value => !value)} aria-pressed={muted} aria-label={muted ? "Lülita mänguhelid sisse" : "Vaigista mänguhelid"} title="Mänguhelid">{muted ? <VolumeX size={20} /> : <Volume2 size={20} />}</button>
            </div>
        </header>
        <div className="sneaky-hud">
            <div><span><Wine size={14} />PITSI</span><output className={state.levelShots >= level.target ? "is-target-met" : ""} aria-live="polite" aria-label={`${state.levelShots} pitsi, taseme eesmärk vähemalt ${level.target}`}>{state.levelShots}<small>/ {level.target}</small>{state.levelShots >= level.target && <Check size={18} aria-label="Eesmärk täis" />}</output></div>
            <div className={state.seconds <= 10 ? "is-urgent" : ""}><span><Timer size={14} />AEGA</span><output>{state.seconds}<small>s</small></output></div>
            <div><span><Trophy size={14} />PUNKTE</span><output>{state.score}</output></div>
            <div className="sneaky-suspicion"><span><Eye size={14} />OHT</span><div role="progressbar" aria-label="Oht vahele jääda" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(state.tension * 100)}><i style={{ transform: `scaleX(${state.tension})` }} /></div></div>
        </div>
        <div className="sneaky-level-bar">
            <div><strong>{String(state.level + 1).padStart(2, "0")} / {String(SNEAKY_LEVELS.length).padStart(2, "0")}</strong><span>{level.name}</span></div>
            <ol aria-label="Tasemed">{SNEAKY_LEVELS.map((item, index) => <li key={item.id} className={index < state.completed ? "is-done" : index === state.level ? "is-current" : ""} aria-current={index === state.level ? "step" : undefined} title={item.name}>{index < state.completed ? <Check size={12} /> : index + 1}<span>{item.name}</span></li>)}</ol>
        </div>
        <div className="sneaky-stage">
            <div ref={mount} className="sneaky-world" role="img" aria-label={`${level.name}. ${level.activity} Pudel on sinu käes.`} aria-busy={loading} inert={boardOpen} />
            {playing && <div className="sneaky-cue" role="status" aria-live="assertive" key={`${state.gaze}-${state.cue}`}><CueIcon size={20} /><span>{cue}</span></div>}
            {state.reactionPlaying && <div className="sneaky-caught-caption" role="status">{state.phase === "caught" ? "MIS SA TEED?!" : "AEG SAI OTSA!"}</div>}
            {!boardOpen && (loading || error) && <div className="sneaky-loading">{loading ? <><LoaderCircle className="ninja-loader" size={28} /><p>Teen elutoa valmis…</p></> : <><h2>OI, MIDAGI JUHTUS.</h2><p role="alert">{error}</p><button type="button" className="ninja-primary" ref={primary} onClick={() => setAttempt(value => value + 1)}><RotateCcw size={20} />Proovi uuesti</button></>}</div>}
            {!boardOpen && !loading && !error && state.phase === "ready" && <div className="sneaky-intro">
                <span className="sneaky-kicker">{SNEAKY_LEVELS.length} TASET. ÜKS VÄGA KAHTLANE PÄEV.</span>
                <h2>PÄRIS VAIKSELT.</h2>
                <ul className="sneaky-rules">
                    <li><Hand size={21} /><span><strong>Hoia nuppu all.</strong> Iga pits annab punkti.</span></li>
                    <li><Eye size={21} /><span><strong>Ta pöördub?</strong> Lase kohe lahti.</span></li>
                    <li><Timer size={21} /><span><strong>Alustuseks vähemalt {SNEAKY_LEVELS[0].target} pitsi / {SNEAKY_LEVELS[0].seconds} s.</strong> Aeg jookseb lõpuni. Iga järgmine tase on pöörasem.</span></li>
                </ul>
                <GameScoreControls session={session} onStart={start} />
                <button type="button" ref={primary} className="ninja-primary" disabled={session.starting || session.saving} onClick={start}>{session.starting ? <LoaderCircle size={20} className="ninja-loader" /> : <Play size={20} fill="currentColor" />}{session.starting ? "Ühendan…" : "Mängi"}</button>
                <button type="button" className="sneaky-other-game" disabled={session.starting} onClick={() => setBoardOpen(true)}><Trophy size={16} />Edetabel</button>
                <button type="button" className="sneaky-other-game" onClick={onNinja}><Swords size={16} />Ära puutu laudurit!</button>
                {onTara && <button type="button" className="sneaky-other-game" onClick={onTara}><Recycle size={16} />Taara Kuningas</button>}
            </div>}
            {!boardOpen && state.phase === "level-complete" && next && <div className="sneaky-result sneaky-level-result" key={state.level}>
                <span className="sneaky-kicker" role="status"><Check size={16} /> TASE {state.level + 1} LÄBITUD</span>
                <h2>MÄRKAMATULT!</h2>
                <p className="sneaky-final-meta">{state.levelShots} pitsi · eesmärk vähemalt {level.target}</p>
                <div className="sneaky-next-level"><span>JÄRGMINE PEATUS</span><h3>{next.name}</h3><p>{next.activity}</p><strong><Wine size={18} />{next.target} pitsi <Timer size={18} />{next.seconds} s</strong></div>
                <button ref={primary} type="button" className="ninja-primary" onClick={() => { release(); api.current?.nextLevel(); requestAnimationFrame(() => holdButton.current?.focus({ preventScroll: true })); }}>Järgmine tase<ArrowRight size={20} /></button>
            </div>}
            {!boardOpen && !loading && !error && (state.phase === "paused" || result) && <div className={`sneaky-result ${state.phase === "caught" ? "is-caught" : ""}`}>
                <span className="sneaky-kicker">{state.phase === "paused" ? "KÕIK ON KONTROLLI ALL." : state.phase === "caught" ? "NO NÜÜD ON KÕIK." : won ? "ÄMM EI KAHTLUSTANUD MIDAGI." : "AEG SAI OTSA."}</span>
                <h2>{state.phase === "paused" ? "VÄIKE PAUS." : state.phase === "caught" ? "MIS SA TEED?" : won ? "PUHTALT PÄÄSESID!" : "NAPILT PUUDU!"}</h2>
                {result && <><div className="sneaky-final-score" role="status"><strong>{state.score}</strong><span>punkti</span></div><p className="sneaky-final-meta">{state.completed} / {SNEAKY_LEVELS.length} taset läbitud <span>·</span> rekord {best}</p>{!won && <p className="sneaky-final-meta">{level.name}: {state.levelShots} / {level.target} pitsi</p>}</>}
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
            <div className="sneaky-sip-progress"><span>{playing ? state.holding ? "Võtad pitsi…" : state.gaze === "watching" ? "Püsi paigal." : "Pudel peidus." : state.phase === "caught" ? "Vahele jäid!" : won ? "Kõik tasemed läbitud!" : "Pudel peidus."}</span><progress value={state.progress} max={1} aria-label="Järgmine pits" /></div>
            <button ref={holdButton} className="sneaky-hold" type="button" disabled={!playing || loading || state.entering} aria-label="Hoia pudelit" aria-pressed={state.holding} aria-describedby="sneaky-keyboard" title="Hoia hiire, puute või tühikuga; vabasta pudeli peitmiseks"
                onPointerDown={event => { if (event.button !== 0) return; event.preventDefault(); event.currentTarget.focus({ preventScroll: true }); event.currentTarget.setPointerCapture(event.pointerId); changeHold(`pointer-${event.pointerId}`, true); }}
                onPointerUp={event => { changeHold(`pointer-${event.pointerId}`, false); if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); }}
                onPointerCancel={event => changeHold(`pointer-${event.pointerId}`, false)} onLostPointerCapture={event => changeHold(`pointer-${event.pointerId}`, false)} onContextMenu={event => event.preventDefault()}
                onBlur={release}><Hand size={22} /><span>{state.holding && state.gaze !== "away" ? "LASE LAHTI!" : "HOIA JA VÕTA PITS"}</span></button>
            <span className="sneaky-dodges"><EyeOff size={16} />{state.dodges}<span> pilku välditud</span></span>
        </div>
        <p className="sr-only" id="sneaky-keyboard">Hoia nuppu all hiire või puudutusega. Klaviatuuril hoia tühikut. Vabasta, et pudel peita. Hoiatuse ajal lase lahti ja oota, kuni ta enam ei vaata. Täida iga taseme pitside eesmärk enne aja lõppu. {SNEAKY_LEVELS.length} taset, elutoast ema sünnipäevani. Escape peatab mängu.</p>
    </section>;
}
