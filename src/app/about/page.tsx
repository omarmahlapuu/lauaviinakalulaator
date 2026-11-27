import type { Metadata } from "next";
import InfoLayout, { unofficialNotice } from "../../components/InfoLayout";

export const metadata: Metadata = {
    title: "Projektist ja privaatsusest | Laua Viina Kalkulaator",
    description: "Mitteametlik isiklik projekt, mis ei ole seotud Livikoga. Lühidalt hinnainfost ja mänguandmete kasutamisest.",
};

export default function AboutPage() {
    return <InfoLayout>
        <section id="projekt"><h2>Projektist</h2>
            <p><strong>{unofficialNotice}</strong> Liviko ei halda, sponsoreeri ega toeta seda veebilehte.</p>
            <p>See on tulu mitteteeniv hobi- ja õppeprojekt, mitte e-pood. Kaubamärgid kuuluvad nende omanikele; nende kasutamine ei tähenda koostööd ega heakskiitu.</p>
            <h3>Hinnad on orientiir.</h3><p>Kontrollime poehindu kell 06.00, 12.00 ja 17.00 Eesti aja järgi. Uuendus võib ebaõnnestuda ning alles jääb viimane teadaolev hind. Lõpliku hinna ja saadavuse leiad alati poest.</p>
            <p>Animatsioonid ja mängud on virtuaalsed ega mõõda joovet või juhtimisvõimet.</p>
        </section>
        <section id="privaatsus"><h2>Privaatsus</h2>
            <p><strong>Hüüdnimi ja tulemus on edetabelis avalikud.</strong> Salvestame ka mängu näitajad, aja ja pseudonüümse mängija tunnuse. Ära kasuta pärisnime ega kontaktandmeid. Tühja hüüdnimega mängu tulemust serverisse ei saadeta.</p>
            <p>Brauser mäletab hüüdnime ja rekordeid. Mängija küpsis kestab kuni 365 päeva; kohalik salvestus jääb kuni eemaldamiseni. Vanusevalik säilib vahelehe seansis ja seda serverisse ei saadeta.</p>
            <p>Külastusstatistikat ja lehe jõudlust mõõdame Cloudflare Web Analyticsiga. Hüüdnimesid ja mängutulemusi analüütikasse ei saadeta. <a href="https://developers.cloudflare.com/web-analytics/about/" target="_blank" rel="noopener noreferrer">Lähemalt teenusest</a>.</p>
        </section>
    </InfoLayout>;
}
