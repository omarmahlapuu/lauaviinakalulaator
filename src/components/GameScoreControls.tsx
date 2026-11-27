import { RotateCcw } from "lucide-react";
import Link from "next/link";
import type { useGameSession } from "../hooks/useGameSession";

export default function GameScoreControls({ session, onStart, showNickname = true }: { session: ReturnType<typeof useGameSession>; onStart: () => void; showNickname?: boolean }) {
    return <div className="game-score-controls">
        {showNickname && <label className="game-nickname"><span>Hüüdnimi <small>avalikus edetabelis</small></span><input value={session.nickname} onChange={event => session.setNickname(event.target.value)} maxLength={20} autoComplete="nickname" placeholder="Nimeta külaline" disabled={session.starting || session.saving} onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); onStart(); } }} /></label>}
        {showNickname && <p className="game-privacy-note">Hüüdnimi ja tulemus on avalikud. <Link href="/privacy" target="_blank" rel="noreferrer">Privaatsus<span className="sr-only"> (avaneb uuel vahelehel)</span></Link></p>}
        {session.status && <p className="game-save-status" role="status">{session.status}</p>}
        {session.saveFailed && <button className="game-save-retry" type="button" disabled={session.saving} onClick={() => void session.retrySave()}><RotateCcw size={16} />Salvesta uuesti</button>}
    </div>;
}
