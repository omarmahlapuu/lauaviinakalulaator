import { useEffect, useId, useRef, useState } from "react";
import { Play, Volume2, VolumeX, X } from "lucide-react";
import soundtrack from "../assets/lauaviin.mp3";

const AudioPlayer = () => {
    const audioRef = useRef<HTMLAudioElement>(null);
    const [playing, setPlaying] = useState(false);
    const [failed, setFailed] = useState(false);
    const [hintVisible, setHintVisible] = useState(false);
    const hintDismissed = useRef(false);
    const hintId = useId();

    const dismissHint = () => {
        hintDismissed.current = true;
        setHintVisible(false);
    };

    useEffect(() => {
        const timer = window.setTimeout(() => {
            if (!hintDismissed.current) setHintVisible(true);
        }, 900);
        return () => window.clearTimeout(timer);
    }, []);

    useEffect(() => {
        if (!hintVisible) return;
        const escape = (event: KeyboardEvent) => { if (event.key === "Escape") dismissHint(); };
        const timer = window.setTimeout(dismissHint, 8000);
        document.addEventListener("keydown", escape);
        return () => {
            window.clearTimeout(timer);
            document.removeEventListener("keydown", escape);
        };
    }, [hintVisible]);

    const toggle = async () => {
        dismissHint();
        const audio = audioRef.current;
        if (!audio) return;
        if (!audio.paused) { audio.pause(); return; }
        try { await audio.play(); setFailed(false); }
        catch { setFailed(true); }
    };

    return (
        <div className="sound-control" data-enter="header">
            <audio ref={audioRef} src={soundtrack} loop preload="none" onPlay={() => { setPlaying(true); dismissHint(); }} onPause={() => setPlaying(false)} />
            <button type="button" className={`sound-button ${playing ? "is-playing" : ""}`} onClick={toggle} aria-pressed={playing}
                aria-label={playing ? "Peata muusika" : "Käivita muusika"} aria-describedby={hintVisible ? hintId : undefined}
                title={failed ? "Heli ei käivitunud. Proovi uuesti." : playing ? "Peata muusika" : "Käivita muusika"}>
                {playing ? <Volume2 size={17} /> : <VolumeX size={17} />}
                <span>Soundtrack</span>
                <span className="equalizer" aria-hidden="true"><i /><i /><i /><i /></span>
            </button>
            {hintVisible && <aside className="sound-hint" aria-label="Muusika soovitus">
                <button type="button" className="sound-hint-play" onClick={toggle}>
                    <span className="sound-hint-icon" aria-hidden="true"><Play size={15} fill="currentColor" /></span>
                    <span id={hintId}>Pane lugu käima</span>
                </button>
                <button type="button" className="sound-hint-close" onClick={dismissHint} aria-label="Sulge muusika soovitus" title="Sulge"><X size={15} /></button>
            </aside>}
        </div>
    );
};
export default AudioPlayer;
