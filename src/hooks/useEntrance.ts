import { useLayoutEffect } from "react";
import type { RefObject } from "react";

export const useEntrance = (rootRef: RefObject<HTMLElement | null>) => {
    useLayoutEffect(() => {
        const root = rootRef.current;
        const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
        if (!root || motion.matches || !("IntersectionObserver" in window)) return;
        const elements = Array.from(root.querySelectorAll<HTMLElement>("[data-enter]"));
        const observer = new IntersectionObserver(entries => {
            entries.forEach(entry => {
                if (!entry.isIntersecting) return;
                const element = entry.target as HTMLElement;
                element.dataset.enterState = "entering";
                observer.unobserve(element);
            });
        }, { threshold: 0.08 });

        // Reserve layout immediately; only opacity and transforms move during the reveal.
        elements.forEach(element => {
            const box = element.getBoundingClientRect();
            const inView = box.bottom > 0 && box.top < window.innerHeight && box.right > 0 && box.left < window.innerWidth;
            element.dataset.enterState = inView ? "entering" : "pending";
            if (!inView) {
                element.dataset.enterImmediate = "true";
                observer.observe(element);
            }
        });
        root.dataset.entrance = "active";

        const finish = (event: AnimationEvent) => {
            if (event.animationName.startsWith("enter-") && event.target instanceof HTMLElement && event.target.hasAttribute("data-enter")) {
                event.target.dataset.enterState = "done";
            }
        };
        const focus = (event: FocusEvent) => {
            if (!(event.target instanceof HTMLElement)) return;
            let element = event.target.closest<HTMLElement>("[data-enter]");
            while (element && root.contains(element)) {
                element.dataset.enterState = "done";
                observer.unobserve(element);
                element = element.parentElement?.closest<HTMLElement>("[data-enter]") ?? null;
            }
        };
        const stop = () => {
            if (!motion.matches) return;
            observer.disconnect();
            delete root.dataset.entrance;
            elements.forEach(element => { element.dataset.enterState = "done"; });
        };
        root.addEventListener("animationend", finish);
        root.addEventListener("focusin", focus);
        motion.addEventListener("change", stop);
        return () => {
            observer.disconnect();
            root.removeEventListener("animationend", finish);
            root.removeEventListener("focusin", focus);
            motion.removeEventListener("change", stop);
            delete root.dataset.entrance;
            elements.forEach(element => {
                delete element.dataset.enterState;
                delete element.dataset.enterImmediate;
            });
        };
    }, [rootRef]);
};
