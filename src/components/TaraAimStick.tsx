import { useId, useRef, type KeyboardEvent, type PointerEvent } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Move } from "lucide-react";
import { boundedTaraAim, taraAimFromStick, taraStickFromAim, type TaraAim } from "../game/taraAim";

export default function TaraAimStick({ aim, onChange }: { aim: TaraAim; onChange: (angle: number, power: number) => void }) {
    const pointer = useRef<number | null>(null), description = useId();
    const position = taraStickFromAim(aim);
    const update = (event: PointerEvent<HTMLButtonElement>) => {
        const box = event.currentTarget.getBoundingClientRect(), radius = box.width / 2 - 18;
        const next = taraAimFromStick((event.clientX - box.left - box.width / 2) / radius, (event.clientY - box.top - box.height / 2) / radius);
        onChange(next.angle, next.power);
    };
    const down = (event: PointerEvent<HTMLButtonElement>) => {
        if (event.button !== 0 || pointer.current !== null) return;
        event.preventDefault(); event.stopPropagation();
        pointer.current = event.pointerId; event.currentTarget.setPointerCapture(event.pointerId); event.currentTarget.focus({ preventScroll: true }); update(event);
    };
    const move = (event: PointerEvent<HTMLButtonElement>) => {
        if (pointer.current !== event.pointerId) return;
        event.preventDefault(); event.stopPropagation(); update(event);
    };
    const finish = (event: PointerEvent<HTMLButtonElement>) => {
        if (pointer.current !== event.pointerId) return;
        pointer.current = null;
        if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    };
    const key = (event: KeyboardEvent<HTMLButtonElement>) => {
        const step = event.shiftKey ? 5 : 2;
        let next: TaraAim;
        switch (event.key) {
            case "ArrowLeft": next = boundedTaraAim(aim.angle + step, aim.power); break;
            case "ArrowRight": next = boundedTaraAim(aim.angle - step, aim.power); break;
            case "ArrowUp": next = boundedTaraAim(aim.angle, aim.power - step); break;
            case "ArrowDown": next = boundedTaraAim(aim.angle, aim.power + step); break;
            case "Home": next = { angle: 0, power: 42 }; break;
            default: return;
        }
        event.preventDefault(); onChange(next.angle, next.power);
    };
    return <button type="button" className="tara-aim-stick" aria-label="Sihtimise juhtkang" aria-describedby={description}
        onPointerDown={down} onPointerMove={move}
        onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish} onKeyDown={key}>
        <span className="tara-stick-axis is-horizontal" aria-hidden="true" /><span className="tara-stick-axis is-vertical" aria-hidden="true" />
        <ChevronUp className="tara-stick-up" size={14} aria-hidden="true" /><ChevronDown className="tara-stick-down" size={14} aria-hidden="true" />
        <ChevronLeft className="tara-stick-left" size={14} aria-hidden="true" /><ChevronRight className="tara-stick-right" size={14} aria-hidden="true" />
        <span className="tara-stick-thumb" style={{ left: `calc(50% + ${position.x} * (var(--tara-stick-half) - 18px))`, top: `calc(50% + ${position.y} * (var(--tara-stick-half) - 18px))` }} aria-hidden="true"><Move size={15} /></span>
        <span id={description} className="sr-only">Siht {aim.angle} kraadi. Jõud {aim.power} protsenti.</span>
    </button>;
}
