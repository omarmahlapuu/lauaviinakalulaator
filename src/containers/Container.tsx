import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { bottleAsset, formatSize } from "../data/bottleModel";
import type { BottleSize, BottleCrowd } from "../types";
import { X } from "lucide-react";
import { useCinematicStage } from "../hooks/useCinematicStage";
import { useShotReminder } from "../hooks/useShotReminder";

const BottleScene = lazy(() => import("../components/BottleScene"));

const Container = ({ size, crowd, onShotTaken }: { size: BottleSize; crowd:BottleCrowd; onShotTaken:() => void }) => {
    const stage = useRef<HTMLElement>(null);
    const [state, setState] = useState({ available:false, busy:false });
    const trigger = useRef<HTMLButtonElement>(null);
    const stopReminder = useShotReminder(trigger, state.available, state.busy);
    useCinematicStage(stage, state.busy);
    useEffect(() => {
        const element = stage.current;
        element?.addEventListener("shot-taken", onShotTaken);
        return () => element?.removeEventListener("shot-taken", onShotTaken);
    }, [onShotTaken]);
    useEffect(() => {
        const element = stage.current;
        const update = (event: Event) => setState((event as CustomEvent<typeof state>).detail);
        element?.addEventListener("pour-state", update);
        return () => element?.removeEventListener("pour-state", update);
    }, []);
    return <section className="product-stage" ref={stage} aria-label="Pudeli vaade">
        <button type="button" className="cinematic-close" onClick={() => stage.current?.dispatchEvent(new Event("pour-cancel"))} title="Tagasi kalkulaatori juurde" aria-label="Sulge animatsioon"><X size={22} /></button>
        <button type="button" className="votuaeg" ref={trigger} data-enter="stamp" disabled={!state.available || state.busy} onClick={() => { stopReminder(); stage.current?.dispatchEvent(new Event("pour-request")); }} title={state.busy ? "Võtt käib" : !state.available ? "Ootan pudelit või vähendatud liikumine" : "Vala pits · klaasiheli"} aria-label="Võtuaeg! Vala pits" aria-busy={state.busy}>VÕTUAEG!</button>
        <Suspense fallback={<div className="bottle-canvas"><span className="model-status"><span className="loader" /></span></div>}>
            <BottleScene size={size} asset={bottleAsset} crowd={crowd} />
        </Suspense>
        <span className="volume-label"><span data-enter="rise">{formatSize(size)}</span></span>
    </section>;
};
export default Container;
