import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export const unofficialNotice = "Mitteametlik isiklik projekt. Ei ole seotud Livikoga.";

export default function InfoLayout({ children }: { children: React.ReactNode }) {
    return <div className="info-shell">
        <a className="info-skip" href="#info-content">Liigu sisuni</a>
        <header className="info-header">
            <Link href="/" className="wordmark" aria-label="Laua Viina kalkulaator, avaleht"><span className="brand-stamp" aria-hidden="true">LV.</span><span>LAUA VIIN<small>KALKULAATOR</small></span></Link>
            <Link href="/" className="info-back"><ArrowLeft size={17} /><span>Tagasi kalkulaatorisse</span></Link>
        </header>
        <main id="info-content" className="info-main">
            <div className="info-heading"><h1>Projektist ja privaatsusest.</h1></div>
            <div className="info-copy">{children}</div>
        </main>
        <footer className="info-footer"><p>18+ · Alkohol võib kahjustada tervist.</p><p>Uuendatud 27.11.2026</p></footer>
    </div>;
}
