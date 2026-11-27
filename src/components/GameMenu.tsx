import { useEffect, useRef, useState } from "react";
import { ArrowLeft, EyeOff, Gamepad2, Play, Recycle, Swords, Trophy } from "lucide-react";
import type { GameId } from "../types";
import { readNinjaBest } from "../game/ninjaScores";
import { readSneakyBest } from "../game/sneakyScores";
import { readTaraBest } from "../game/taraScores";

const games = [
    { id: "tara", name: "Taara Kuningas", description: "Nipsa taara ämbrisse. Hoia Laudur alles.", icon: Recycle, unit: "p", record: readTaraBest },
    { id: "sneaky", name: "Vahele jäid!", description: "Võta salaja lonks. Ära lase end tabada.", icon: EyeOff, unit: "lonksu", record: readSneakyBest },
    { id: "ninja", name: "Ära puutu laudurit!", description: "Lõika pealekaid. Laudur jäta puutumata.", icon: Swords, unit: "p", record: readNinjaBest },
] as const;
const number = new Intl.NumberFormat("et-EE", { notation: "compact", maximumFractionDigits: 0 });

export default function GameMenu({ onSelect, onClose }: { onSelect: (game: GameId) => void; onClose: () => void }) {
    const root = useRef<HTMLElement>(null), first = useRef<HTMLButtonElement>(null);
    const [records] = useState(() => games.map(game => game.record()));
    useEffect(() => {
        const overflow = document.documentElement.style.overflowY;
        document.documentElement.style.overflowY = "hidden";
        first.current?.focus({ preventScroll: true });
        const keydown = (event: KeyboardEvent) => {
            if (event.key === "Escape") { event.preventDefault(); onClose(); return; }
            if (event.key !== "Tab" || !root.current) return;
            const controls = Array.from(root.current.querySelectorAll<HTMLButtonElement>("button")).filter(button => button.getClientRects().length);
            const start = controls[0], end = controls[controls.length - 1];
            if (event.shiftKey && document.activeElement === start) { event.preventDefault(); end?.focus(); }
            else if (!event.shiftKey && document.activeElement === end) { event.preventDefault(); start?.focus(); }
        };
        document.addEventListener("keydown", keydown);
        return () => { document.documentElement.style.overflowY = overflow; document.removeEventListener("keydown", keydown); };
    }, [onClose]);
    return <section ref={root} className="game-menu" role="dialog" aria-modal="true" aria-labelledby="game-menu-title">
        <header className="game-menu-header">
            <button type="button" className="ninja-icon" onClick={onClose} aria-label="Tagasi kalkulaatorisse" title="Tagasi kalkulaatorisse"><ArrowLeft size={22} /></button>
            <h1 id="game-menu-title"><Gamepad2 size={23} />MINIMÄNGUD</h1>
        </header>
        <div className="game-menu-content">
            <h2>VALI OMA MÄNG.</h2>
            <div className="game-menu-grid">
                {games.map((game, index) => <button key={game.id} ref={index === 0 ? first : undefined} type="button" className={`game-choice is-${game.id}`} onClick={() => onSelect(game.id)} aria-label={`Mängi: ${game.name}`}>
                    <div className="game-choice-preview"><img src={`/images/games/${game.id}.png`} width={720} height={450} alt="" /><span className="game-choice-symbol" aria-hidden="true"><game.icon size={21} /></span></div>
                    <div className="game-choice-content"><h3>{game.name}</h3><p>{game.description}</p><div className="game-choice-bottom"><span className="game-choice-record"><Trophy size={14} />{number.format(records[index])} {game.unit}</span><span className="game-choice-play"><Play size={16} fill="currentColor" />Mängi</span></div></div>
                </button>)}
            </div>
        </div>
    </section>;
}
