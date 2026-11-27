"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Ban } from "lucide-react";
import { readAgeChoice, rememberAgeChoice, type AgeChoice } from "../data/ageCheck";

export default function AgeGate({ children }: { children: React.ReactNode }) {
    const [choice, setChoice] = useState<AgeChoice>("pending");
    const dialog = useRef<HTMLDivElement>(null), heading = useRef<HTMLHeadingElement>(null);
    useEffect(() => { setChoice(readAgeChoice()); }, []);
    useEffect(() => {
        if (choice === "adult") return;
        const previous = document.documentElement.style.overflowY;
        document.documentElement.style.overflowY = "hidden";
        heading.current?.focus({ preventScroll: true });
        return () => { document.documentElement.style.overflowY = previous; };
    }, [choice]);
    const choose = (value: AgeChoice) => { rememberAgeChoice(value); setChoice(value); };
    if (choice === "adult") return <>{children}</>;

    return <div className="age-gate">
        <div ref={dialog} className="age-dialog" role="dialog" aria-modal="true" aria-labelledby="age-title" aria-describedby="age-description" onKeyDown={event => {
            if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); }
            if (event.key !== "Tab") return;
            const controls = Array.from(dialog.current?.querySelectorAll<HTMLElement>("button:not(:disabled),a[href]") ?? []);
            const first = controls[0], last = controls[controls.length - 1];
            if (event.shiftKey && (document.activeElement === first || document.activeElement === heading.current)) { event.preventDefault(); last?.focus(); }
            else if (!event.shiftKey && (document.activeElement === last || document.activeElement === heading.current)) { event.preventDefault(); first?.focus(); }
        }}>
            <p className="age-brand">LAUA VIINA KALKULAATOR</p>
            <div className="age-mark" aria-hidden="true">{choice === "minor" ? <Ban size={34} /> : "18+"}</div>
            <h1 ref={heading} id="age-title" tabIndex={-1}>{choice === "minor" ? "See leht on ainult täisealistele." : "Kas oled vähemalt 18-aastane?"}</h1>
            <p id="age-description">{choice === "minor" ? "Alaealistele ei ole selle lehe sisu kättesaadav." : "Sisenemiseks kinnita, et oled 18-aastane või vanem."}</p>
            {choice === "minor" ? <button className="age-secondary" type="button" onClick={() => choose("pending")}><ArrowLeft size={17} />Muuda vastust</button> : <div className="age-actions">
                <button className="age-primary" type="button" onClick={() => choose("adult")}>Jah, olen vähemalt 18<ArrowRight size={18} /></button>
                <button className="age-secondary" type="button" onClick={() => choose("minor")}><ArrowLeft size={17} />Ei, olen alla 18</button>
            </div>}
            <div className="age-meta"><p>Valik jääb meelde selle vahelehe seansiks.</p><Link href="/about">Projektist ja privaatsus</Link></div>
        </div>
    </div>;
}
