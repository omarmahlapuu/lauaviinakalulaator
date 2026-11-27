import { useLayoutEffect, useState } from "react";
import type { RefObject } from "react";

export const usePageOverflow = (rootRef: RefObject<HTMLElement | null>) => {
    const [scrolls, setScrolls] = useState(false);
    useLayoutEffect(() => {
        const root = rootRef.current;
        if (!root) return;
        const workspace = root.querySelector<HTMLElement>(".workspace");
        // Layout tracks/heights exclude temporary entrance/fullscreen transforms.
        const measure = () => {
            const visible = root.getClientRects().length > 0;
            const overflows = root.offsetHeight > document.documentElement.clientHeight + 1;
            const singleRow = Boolean(workspace && getComputedStyle(workspace).gridTemplateRows.trim().split(/\s+/).length === 1);
            root.dataset.fitsViewport = String(visible && singleRow && !overflows);
            setScrolls(visible && overflows);
        };
        const observer = new ResizeObserver(measure);
        observer.observe(root);
        window.addEventListener("resize", measure);
        window.visualViewport?.addEventListener("resize", measure);
        measure();
        return () => {
            observer.disconnect(); window.removeEventListener("resize", measure);
            window.visualViewport?.removeEventListener("resize", measure);
            delete root.dataset.fitsViewport;
        };
    }, [rootRef]);
    return scrolls;
};
