import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Crown, EyeOff, Gauge, Hand, Heart, LoaderCircle, MoveHorizontal, PackageCheck, Pause, Play, Recycle, RotateCcw, Send, Swords, Trophy, Volume2, VolumeX } from "lucide-react";
import type { TaraScene } from "../game/taraScene";
import type { TaraSnapshot, TaraEvent } from "../game/taraRound";
import { TARA_NAMES, type TaraKind } from "../game/taraCatalog";
import { readTaraBest, saveTaraBest } from "../game/taraScores";
import { useGameSession } from "../hooks/useGameSession";
import GameScoreControls from "./GameScoreControls";
import Leaderboard from "./Leaderboard";

const initial: TaraSnapshot = { phase: "ready", mode: "aim", score: 0, mistakes: 0, recycled: 0, saved: 0, completed: 0, total: 15, banks: 0, distance: 5.5, current: "limpa", upcoming: ["limpa", "arctic", "mahl"], reason: null };
const photo = (kind: TaraKind) => kind === "vodka" ? "/images/lauaviin.jpeg" : `/images/${kind}.webp`;
const compact = new Intl.NumberFormat("et-EE", { notation: "compact", maximumFractionDigits: 0 });
const feedbackText = (event: TaraEvent) => event.type === "bank" ? `${Math.min(4, event.banks + 1)}× PÕRGE!` : event.type === "score" ? `${event.banks ? "SEINAST! " : "SEES! "}+${event.points}` : event.type === "saved" ? "LAUDUR PÄÄSTETUD! +15" : event.type === "miss" ? "NAPILT MÖÖDA." : event.points === -1 ? "RAHULIKULT. PANE ÕRNALT MAHA." : event.kind === "vodka" ? "LAUDURIT EI VISATA!" : "PEALEKAS KÄIB TAARASSE!";

export default function TaaraGame({ onClose, onSneaky, onNinja }: { onClose: () => void; onSneaky: () => void; onNinja: () => void }) {
    const root = useRef<HTMLElement>(null), mount = useRef<HTMLDivElement>(null), primary = useRef<HTMLButtonElement>(null), throwButton = useRef<HTMLButtonElement>(null), api = useRef<TaraScene | null>(null);
    const [state, setState] = useState(initial), [best, setBest] = useState(readTaraBest), [aim, setAim] = useState({ angle: 0, power: 42 });
    const [loading, setLoading] = useState(true), [error, setError] = useState(""), [attempt, setAttempt] = useState(0), [muted, setMuted] = useState(false), [feedback, setFeedback] = useState<TaraEvent | null>(null);
    const session = useGameSession("tara");
    const { finish } = session;
    const [boardOpen, setBoardOpen] = useState(false);
    useEffect(() => {
        if (state.phase === "over" && state.reason) finish({ score: state.score, bestCombo: 0, durationMs: api.current?.durationMs || 0, mistakes: state.mistakes, reason: state.reason, recycled: state.recycled, saved: state.saved, completed: state.completed });
    }, [state, finish]);
    useEffect(() => {
        const controller = new AbortController(); let scene: TaraScene | undefined;
        setLoading(true); setError(""); setState(initial); setFeedback(null);
        void import("../game/taraScene").then(module => module.createTaraScene(mount.current!, setState, setFeedback, setAim, controller.signal)).then(value => {
            scene = value; if (controller.signal.aborted) { value.dispose(); return; }
            api.current = value; setLoading(false);
        }).catch(reason => { if (!controller.signal.aborted) { setError(reason instanceof Error ? reason.message : "Mängu ei saanud laadida."); setLoading(false); } });
        return () => { controller.abort(); api.current = null; scene?.dispose(); };
    }, [attempt]);
    useEffect(() => { api.current?.mute(muted); }, [muted, loading]);
    useEffect(() => {
        if (state.phase === "over") setBest(saveTaraBest(state.score));
        if (state.phase !== "running" && !loading) primary.current?.focus({ preventScroll: true });
    }, [state.phase, state.score, loading]);
    useEffect(() => {
        if (!feedback) return;
        const timer = window.setTimeout(() => setFeedback(null), 1400); return () => clearTimeout(timer);
    }, [feedback]);
    useEffect(() => {
        if (state.phase === "running" && state.mode === "aim" && !loading && document.activeElement === document.body) throwButton.current?.focus({ preventScroll: true });
    }, [state.phase, state.mode, loading]);
    useEffect(() => {
        const overflow = document.documentElement.style.overflowY; document.documentElement.style.overflowY = "hidden";
        const keydown = (event: KeyboardEvent) => {
            if (event.key === "Escape") { event.preventDefault(); if (boardOpen) setBoardOpen(false); else if (state.phase === "running") api.current?.pause(); else onClose(); return; }
            if (event.key !== "Tab" || !root.current) return;
            const controls = Array.from(root.current.querySelectorAll<HTMLElement>("button:not(:disabled),input:not(:disabled),a[href]")).filter(element => element.getClientRects().length);
            const first = controls[0], last = controls[controls.length - 1];
            if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
            else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
        };
        document.addEventListener("keydown", keydown);
        return () => { document.documentElement.style.overflowY = overflow; document.removeEventListener("keydown", keydown); };
    }, [onClose, state.phase, boardOpen]);
    const start = () => { void session.start(() => { setFeedback(null); api.current?.start(); requestAnimationFrame(() => throwButton.current?.focus({ preventScroll: true })); }); };
    const resume = () => { api.current?.resume(); requestAnimationFrame(() => throwButton.current?.focus({ preventScroll: true })); };
    const changeAim = (angle: number, power: number) => { setAim({ angle, power }); api.current?.aim(angle, power); };
    const canAct = !boardOpen && !loading && !error && state.phase === "running" && state.mode === "aim";
    const queuePosition = Math.min(state.total, state.completed + (state.mode === "result" ? 0 : 1));
    const otherGames = <div className="tara-other-games"><button type="button" onClick={onSneaky}><EyeOff size={16} />Vahele jäid!</button><button type="button" onClick={onNinja}><Swords size={16} />Ära puutu laudurit!</button></div>;
    return <section className="tara-shell" ref={root} role="dialog" aria-modal="true" aria-labelledby="tara-title" data-phase={state.phase} data-mode={state.mode} data-kind={state.current}>
        <header className="tara-header">
            <button type="button" className="ninja-icon" onClick={onClose} aria-label="Tagasi mänguvalikusse" title="Tagasi mänguvalikusse"><ArrowLeft size={22} /></button>
            <h1 id="tara-title">TAARA KUNINGAS</h1>
            <div className="tara-header-tools">
                <button type="button" className="ninja-icon" disabled={session.starting || session.saving || state.phase === "running"} aria-label="Ava edetabel" title="Edetabel" onClick={() => setBoardOpen(true)}><Trophy size={20} /></button>
                <button type="button" className="ninja-icon" disabled={loading || Boolean(error) || (state.phase !== "running" && state.phase !== "paused")} aria-label={state.phase === "paused" ? "Jätka mängu" : "Peata mäng"} title={state.phase === "paused" ? "Jätka mängu" : "Peata mäng"} onClick={() => state.phase === "running" ? api.current?.pause() : resume()}>{state.phase === "paused" ? <Play size={20} /> : <Pause size={20} />}</button>
                <button type="button" className="ninja-icon" onClick={() => setMuted(value => !value)} aria-pressed={muted} aria-label={muted ? "Lülita mänguhelid sisse" : "Vaigista mänguhelid"} title="Mänguhelid">{muted ? <VolumeX size={20} /> : <Volume2 size={20} />}</button>
            </div>
        </header>
        <div className="tara-hud">
            <div><span>PUNKTE</span><output data-tara-score aria-live="polite">{state.score}</output></div>
            <div><span><Trophy size={13} />REKORD</span><output>{best > 9999 ? compact.format(best) : best}</output></div>
            <div><span><Recycle size={13} />TAARAS</span><output>{state.recycled}<small>/12</small></output></div>
            <div><span>ELUSID</span><div className="tara-lives" role="img" aria-label={`${3 - state.mistakes} elu alles`}>{[0, 1, 2].map(index => <Heart size={20} key={index} className={index < 3 - state.mistakes ? "alive" : "lost"} />)}</div></div>
        </div>
        <div className="tara-stage">
            <div className="tara-world" ref={mount} role="img" aria-label="Kolmemõõtmeline taara viskerada, põrkeseinad, taaraämber ja Lauduri hoiukoht." aria-busy={loading} inert={boardOpen} />
            {!loading && !error && state.phase === "running" && <div className="tara-distance"><Recycle size={16} /><span>{state.distance.toFixed(1).replace(".", ",")} m</span>{state.banks > 0 && <strong>{Math.min(4, state.banks + 1)}×</strong>}</div>}
            {feedback && state.phase === "running" && <div key={feedback.id} className={`tara-feedback ${feedback.type === "miss" || feedback.type === "danger" ? "is-error" : ""}`} role="status">{feedbackText(feedback)}</div>}
            {!boardOpen && (loading || error) && <div className="tara-loading">{loading ? <><LoaderCircle className="ninja-loader" size={28} /><p>Panen taara valmis…</p></> : <><h2>OI, PUDEL KUKKUS.</h2><p role="alert">{error}</p><button className="ninja-primary" type="button" ref={primary} onClick={() => setAttempt(value => value + 1)}><RotateCcw size={20} />Proovi uuesti</button></>}</div>}
            {!boardOpen && !loading && !error && state.phase === "ready" && <div className="tara-intro">
                <span className="tara-kicker"><Crown size={16} />15 PAKENDIT. ÜKS TAARAKUNINGAS.</span>
                <h2>PUHTALT SISSE.</h2>
                <ul className="tara-rules">
                    <li><Hand size={21} /><span><strong>Nipsa pealekas ämbrisse.</strong> Kolm eksimust lõpetavad mängu.</span></li>
                    <li><Recycle size={21} /><span><strong>Seinast on magusam.</strong> Üks põrge annab 2× punkte.</span></li>
                    <li><PackageCheck size={21} /><span><strong>Laudur jääb alles.</strong> Lohista õrnalt hoiukohta või pane kõrvale.</span></li>
                </ul>
                <GameScoreControls session={session} onStart={start} />
                <button className="ninja-primary" type="button" ref={primary} disabled={session.starting || session.saving} onClick={start}>{session.starting ? <LoaderCircle size={20} className="ninja-loader" /> : <Play size={20} fill="currentColor" />}{session.starting ? "Ühendan…" : "Mängi"}</button>
                <button className="tara-restart" type="button" disabled={session.starting} onClick={() => setBoardOpen(true)}><Trophy size={16} />Edetabel</button>
                {otherGames}
            </div>}
            {!boardOpen && !loading && !error && (state.phase === "paused" || state.phase === "over") && <div className="tara-result">
                <span className="tara-kicker">{state.phase === "paused" ? "TAARA VÕIB OODATA." : state.reason === "complete" ? "PLATS ON PUHAS." : "KOLM EKSIMUST."}</span>
                <h2>{state.phase === "paused" ? "VÄIKE PAUS." : state.reason === "complete" ? "TAARA KUNINGAS!" : "ÄMBRIST MÖÖDA."}</h2>
                {state.phase === "over" && <><div className="tara-final-score" role="status"><strong>{state.score}</strong><span>punkti</span></div><p>{state.recycled} taaras <span>·</span> {state.saved} laudurit päästetud</p><p className="tara-record">Rekord {best}</p></>}
                {state.phase === "over" && <GameScoreControls session={session} onStart={start} />}
                <button className="ninja-primary" type="button" ref={primary} disabled={session.starting || session.saving} onClick={() => state.phase === "paused" ? resume() : start()}>{session.starting ? <LoaderCircle size={20} className="ninja-loader" /> : state.phase === "paused" ? <Play size={20} /> : <RotateCcw size={20} />}{session.starting ? "Ühendan…" : state.phase === "paused" ? "Jätka" : "Veel üks!"}</button>
                {state.phase === "over" && <button className="tara-restart" type="button" disabled={session.starting || session.saving} onClick={() => setBoardOpen(true)}><Trophy size={16} />Edetabel</button>}
                {state.phase === "paused" && <button className="tara-restart" type="button" onClick={start}><RotateCcw size={16} />Alusta uuesti</button>}
                {otherGames}
            </div>}
            {boardOpen && <Leaderboard game="tara" onClose={() => { setBoardOpen(false); requestAnimationFrame(() => primary.current?.focus()); }} />}
        </div>
        <div className="tara-controls">
            <div className="tara-queue"><img src={photo(state.current)} alt="" /><div><small>KÄES · {queuePosition}/{state.total}</small><strong>{TARA_NAMES[state.current]}</strong></div><div className="tara-next" aria-label={`Järgmisena: ${state.upcoming.map(kind => TARA_NAMES[kind]).join(", ") || "viimane pakend"}`}>{state.upcoming.map((kind, index) => <img key={`${index}-${kind}`} src={photo(kind)} alt="" />)}</div></div>
            <div className="tara-aim-controls">
                <label><span><MoveHorizontal size={15} />Siht<output>{aim.angle}°</output></span><input type="range" aria-label="Viskesuund" min={-65} max={65} step={1} value={aim.angle} disabled={!canAct} onChange={event => changeAim(Number(event.target.value), aim.power)} /></label>
                <label><span><Gauge size={15} />Jõud<output>{aim.power}%</output></span><input type="range" aria-label="Viskejõud" min={10} max={100} step={1} value={aim.power} disabled={!canAct} onChange={event => changeAim(aim.angle, Number(event.target.value))} /></label>
            </div>
            <div className="tara-actions"><button ref={throwButton} type="button" className="tara-throw" disabled={!canAct} onClick={() => api.current?.flick()}><Send size={19} />Viska</button><button type="button" className="tara-aside" disabled={!canAct} onClick={() => api.current?.place()}><PackageCheck size={19} />Pane kõrvale</button></div>
        </div>
        <p className="sr-only">Lohista pudelit ja vabasta suunaga taaraämbrisse. Seinalt põrge annab kordaja. Laua Viin tuleb aeglaselt parempoolsesse hoiukohta tõsta, mitte visata. Klaviatuuriga vali viskesuund ja jõud liuguritel ning kasuta Viska või Pane kõrvale nuppu. Escape peatab mängu.</p>
    </section>;
}
