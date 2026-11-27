import { useEffect, useState } from "react";
import { LoaderCircle, RefreshCw, Trophy, X } from "lucide-react";
import { gameRequest, type Leader, type Period } from "../game/leaderboardClient";
import type { GameId } from "../types";
import { GAME_NAMES } from "../game/gameResults";

export default function Leaderboard({ onClose, game }: { onClose: () => void; game: GameId }) {
    const [period, setPeriod] = useState<Period>("all");
    const [entries, setEntries] = useState<Leader[]>([]);
    const [loading, setLoading] = useState(true), [error, setError] = useState("");
    const [retry, setRetry] = useState(0);
    useEffect(() => {
        const controller = new AbortController();
        const timeout = window.setTimeout(() => controller.abort(), 10_000);
        let active = true;
        setLoading(true); setError(""); setEntries([]);
        gameRequest<{ entries: Leader[] }>(`leaderboard?game=${game}&period=${period}`, undefined, controller.signal)
            .then(data => { if (active) setEntries(data.entries); })
            .catch(reason => { if (active) setError(reason instanceof Error && reason.name !== "AbortError" ? reason.message : "Päring aegus. Proovi uuesti."); })
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; clearTimeout(timeout); controller.abort(); };
    }, [game, period, retry]);
    return <section className="ninja-board" aria-labelledby="leaderboard-title">
        <div className="ninja-board-heading"><h2 id="leaderboard-title"><Trophy size={24} />EDETABEL</h2><button className="ninja-icon" type="button" onClick={onClose} aria-label="Tagasi mängu" title="Tagasi mängu" autoFocus><X size={22} /></button></div>
        <p className="leaderboard-game-name">{GAME_NAMES[game]}</p>
        <div className="ninja-periods" role="group" aria-label="Edetabeli ajavahemik">
            {([["today", "Täna"], ["week", "See nädal"], ["all", "Kõik ajad"]] as const).map(([value, label]) => <button key={value} type="button" aria-pressed={period === value} onClick={() => setPeriod(value)}>{label}</button>)}
        </div>
        <div className="ninja-board-body" aria-live="polite" aria-busy={loading}>
            {loading ? <p className="ninja-board-notice"><LoaderCircle className="ninja-loader" size={22} />Laen edetabelit…</p> : error ? <div className="ninja-board-notice"><p>{error}</p><button type="button" className="ninja-restart" onClick={() => setRetry(value => value + 1)}><RefreshCw size={16} />Proovi uuesti</button></div> : entries.length === 0 ? <p className="ninja-board-notice">Esimene koht ootab sind.</p> : <ol className="ninja-rankings">{entries.map((entry, index) => <li key={index} className={entry.mine ? "is-mine" : ""}><span className="ninja-rank">{index + 1}</span><span className="ninja-player">{entry.nickname}{entry.mine && <small>sina</small>}</span><strong>{entry.score}<small>{game === "sneaky" ? "lonksu" : "p"}</small></strong></li>)}</ol>}
        </div>
    </section>;
}
