import { useLayoutEffect, useState } from "react";
import type { RefObject } from "react";

export const usePageOverflow = (rootRef: RefObject<HTMLElement | null>) => {
    const [scrolls, setScrolls] = useState(false);
    useLayoutEffect(() => {
        const root = rootRef.current;
        if (!root) return;
        // Layout height excludes temporary entrance/fullscreen transforms.
        const measure = () => setScrolls(root.offsetHeight > document.documentElement.clientHeight + 1);
        const observer = new ResizeObserver(measure);
        observer.observe(root);
        window.addEventListener("resize", measure);
        measure();
        return () => { observer.disconnect(); window.removeEventListener("resize", measure); };
    }, [rootRef]);
    return scrolls;
};
