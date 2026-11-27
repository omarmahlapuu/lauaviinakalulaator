import { useCallback, useEffect, useRef } from "react";
import type { RefObject } from "react";

export const useShotReminder = (buttonRef: RefObject<HTMLButtonElement | null>, available: boolean, busy: boolean) => {
    const nextAt = useRef(Date.now() + 10_000);
    const wasBusy = useRef(false);
    const stop = useRef<(() => void) | null>(null);
    useEffect(() => {
        const button = buttonRef.current;
        if (!button) return;
        if (busy) wasBusy.current = true;
        else if (wasBusy.current) { nextAt.current = Date.now() + 60_000; wasBusy.current = false; }
        const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
        let timer: number | undefined;
        let animation: Animation | null = null;
        const clear = () => {
            window.clearTimeout(timer);
            animation?.cancel(); animation = null;
            delete button.dataset.reminding;
        };
        const schedule = () => {
            clear();
            if (!available || busy || motion.matches || document.hidden) return;
            timer = window.setTimeout(function remind() {
                if (document.hidden || motion.matches) return;
                animation?.cancel();
                nextAt.current = Date.now() + 60_000;
                button.dataset.reminding = "true";
                animation = button.animate([
                    { transform:"rotate(-7deg) translateX(0) scale(1)" },
                    { transform:"rotate(-12deg) translateX(-4px) scale(1.06)" },
                    { transform:"rotate(-2deg) translateX(4px) scale(1.06)" },
                    { transform:"rotate(-11deg) translateX(-3px) scale(1.04)" },
                    { transform:"rotate(-3deg) translateX(3px) scale(1.04)" },
                    { transform:"rotate(-9deg) translateX(-2px) scale(1.02)" },
                    { transform:"rotate(-7deg) translateX(0) scale(1)" },
                ], { duration:900, easing:"ease-in-out" });
                animation.id = "shot-reminder";
                void animation.finished.then(() => { delete button.dataset.reminding; }).catch(() => {});
                timer = window.setTimeout(remind, 60_000);
            }, Math.max(0, nextAt.current - Date.now()));
        };
        stop.current = clear;
        motion.addEventListener("change", schedule);
        document.addEventListener("visibilitychange", schedule);
        schedule();
        return () => {
            clear(); stop.current = null;
            motion.removeEventListener("change", schedule);
            document.removeEventListener("visibilitychange", schedule);
        };
    }, [buttonRef, available, busy]);
    return useCallback(() => { stop.current?.(); nextAt.current = Date.now() + 60_000; }, []);
};
