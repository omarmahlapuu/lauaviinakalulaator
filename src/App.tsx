import { useCallback, useRef, useState } from "react";
import { RotateCcw, Swords, Wine } from "lucide-react";
import AudioPlayer from "./components/AudioPlayer";
import Input from "./components/Input";
import Container from "./containers/Container";
import type { BottleSize, BottleCrowd } from "./types";
import { useEntrance } from "./hooks/useEntrance";
import { usePageOverflow } from "./hooks/usePageOverflow";
import { shotBlur } from "./data/shotEffects";
import BottleNinja from "./components/BottleNinja";

function App() {
    const [size, setSize] = useState<BottleSize>(0.5);
    const [crowd, setCrowd] = useState<BottleCrowd>({ vodka:0, chasers:0, chaserId:"limpa" });
    const [shots, setShots] = useState(0);
    const [clearAt, setClearAt] = useState(0);
    const countShot = useCallback(() => setShots(count => count + 1), []);
    const blur = shotBlur(shots - clearAt);
    const [gameOpen,setGameOpen] = useState(false);
    const gameTrigger = useRef<HTMLButtonElement>(null);
    const gameScroll = useRef(0);
    const openGame = () => { gameScroll.current = window.scrollY; setGameOpen(true); };
    const closeGame = useCallback(() => {
        setGameOpen(false);
        requestAnimationFrame(() => requestAnimationFrame(() => {
            const behavior = document.documentElement.style.scrollBehavior;
            document.documentElement.style.scrollBehavior = "auto"; window.scrollTo(0,gameScroll.current);
            document.documentElement.style.scrollBehavior = behavior; gameTrigger.current?.focus({ preventScroll:true });
        }));
    }, []);
    const shellRef = useRef<HTMLDivElement>(null);
    const scrolls = usePageOverflow(shellRef);
    useEntrance(shellRef);
    return (
        <><div className="app-shell" ref={shellRef} hidden={gameOpen}>
            <header className="site-header">
                <a href="#" className="wordmark" data-enter="header" aria-label="Laua Viina kalkulaator">
                    <span className="brand-stamp" aria-hidden="true">LV.</span>
                    <span>LAUA VIIN<small>KALKULAATOR</small></span>
                </a>
                <nav className="section-nav" data-enter="header" aria-label="Lehe jaotised" hidden={!scrolls}>
                    <a href="#calculator-panel">Kalkulaator</a>
                    <a href="#prices">Ülevaade</a>
                </nav>
                <div className="header-actions">
                    <button type="button" className="game-launch" ref={gameTrigger} onClick={openGame} aria-label="Mängi: Ära puutu laudurit!" title="Ära puutu laudurit!"><Swords size={18} /><span>Minimäng</span></button>
                    <output className="shot-count" aria-live="polite" aria-atomic="true" title="Selle külastuse virtuaalsed pitsid">
                        <Wine size={16} aria-hidden="true" /><span><span className="sr-only">Virtuaalseid pitse võetud: </span><strong>{shots}</strong><span className="shot-count-label"> pitsi</span></span>
                    </output>
                    {blur > 0 && <button type="button" className="sober-button" onClick={() => setClearAt(shots)} title="Lähtesta ainult visuaalne hägusus. See ei kainesta." aria-label="Tõmba kaineks: lähtesta visuaalne hägusus">
                        <RotateCcw size={16} aria-hidden="true" /><span>Tõmba kaineks</span>
                    </button>}
                    <AudioPlayer />
                </div>
            </header>
            <main className="workspace" id="calculator">
                <Container size={size} crowd={crowd} onShotTaken={countShot} />
                <Input size={size} setSize={setSize} onCrowdChange={setCrowd} />
            </main>
            <footer className="site-footer" data-enter="header">
                <span className="footer-brand">LAUA VIIN</span>
                <span>18+ <span className="footer-divider">/</span> Naudi vastutustundlikult.</span>
            </footer>
        </div><div className="vision-overlay" hidden={gameOpen} aria-hidden="true" data-blur={blur} style={{ backdropFilter:`blur(${blur}px)`, WebkitBackdropFilter:`blur(${blur}px)` }} />{gameOpen && <BottleNinja onClose={closeGame} />}</>
    );
}
export default App;
