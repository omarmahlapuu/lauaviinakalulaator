import { useEffect, useRef } from "react";
import type { RefObject } from "react";

export const useCinematicStage = (stageRef: RefObject<HTMLElement | null>, busy: boolean) => {
    const transition = useRef<Animation | null>(null);
    const cleanup = useRef<(() => void) | null>(null);
    useEffect(() => {
        const stage = stageRef.current;
        const canvas = stage?.querySelector<HTMLElement>(".bottle-canvas");
        const shell = stage?.closest<HTMLElement>(".app-shell");
        if (!stage || !canvas || !shell) return;
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const frame = (box: DOMRect) => ({ left:`${box.left}px`, top:`${box.top}px`, width:`${box.width}px`, height:`${box.height}px` });
        if (busy) {
            const from = frame(canvas.getBoundingClientRect());
            transition.current?.cancel();
            const focus = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : stage.querySelector<HTMLElement>(".votuaeg");
            const overflow = document.documentElement.style.overflowY;
            const hidden = Array.from(shell.querySelectorAll<HTMLElement>(".site-header,.calculator,.analytics,.site-footer"));
            hidden.forEach(element => { element.inert = true; element.setAttribute("aria-hidden", "true"); });
            document.documentElement.style.overflowY = "hidden";
            shell.dataset.cinematic = "true";
            stage.classList.add("is-cinematic");
            stage.setAttribute("role", "dialog");
            stage.setAttribute("aria-modal", "true");
            const exit = stage.querySelector<HTMLElement>(".cinematic-close");
            exit?.focus({ preventScroll:true });
            const keydown = (event: KeyboardEvent) => {
                if (event.key === "Escape") { event.preventDefault(); stage.dispatchEvent(new Event("pour-cancel")); }
                if (event.key === "Tab") { event.preventDefault(); exit?.focus(); }
            };
            const resize = () => {
                if (stage.classList.contains("is-returning")) {
                    cleanup.current?.(); stage.classList.remove("is-returning"); return;
                }
                transition.current?.cancel();
                Object.assign(canvas.style, { left:"0px", top:"0px", width:`${innerWidth}px`, height:`${innerHeight}px` });
            };
            document.addEventListener("keydown", keydown);
            window.addEventListener("resize", resize);
            Object.assign(canvas.style, { left:"0px", top:"0px", width:`${innerWidth}px`, height:`${innerHeight}px` });
            transition.current = canvas.animate([from, { left:"0px", top:"0px", width:`${innerWidth}px`, height:`${innerHeight}px` }], { duration:reduced ? 0 : 480, easing:"cubic-bezier(0.22,1,0.36,1)" });
            cleanup.current = () => {
                document.removeEventListener("keydown", keydown);
                window.removeEventListener("resize", resize);
                transition.current?.cancel();
                canvas.style.removeProperty("left"); canvas.style.removeProperty("top");
                canvas.style.removeProperty("width"); canvas.style.removeProperty("height");
                delete shell.dataset.cinematic;
                stage.classList.remove("is-cinematic");
                stage.removeAttribute("role"); stage.removeAttribute("aria-modal");
                hidden.forEach(element => { element.inert = false; element.removeAttribute("aria-hidden"); });
                document.documentElement.style.overflowY = overflow;
                if (focus?.isConnected) focus.focus({ preventScroll:true });
                cleanup.current = null;
            };
        } else if (cleanup.current) {
            const from = frame(canvas.getBoundingClientRect());
            transition.current?.cancel();
            const slot = stage.getBoundingClientRect();
            const bottom = innerWidth <= 700 ? 20 : 30;
            const to = { left:`${slot.left}px`, top:`${slot.top}px`, width:`${slot.width}px`, height:`${Math.max(1, slot.height - bottom)}px` };
            stage.classList.add("is-returning");
            const animation = canvas.animate([from, to], { duration:reduced ? 0 : 450, easing:"cubic-bezier(0.22,1,0.36,1)", fill:"forwards" });
            transition.current = animation;
            void animation.finished.then(() => {
                cleanup.current?.(); stage.classList.remove("is-returning");
            }).catch(() => {});
        }
    }, [busy, stageRef]);
    useEffect(() => () => { cleanup.current?.(); }, []);
};
