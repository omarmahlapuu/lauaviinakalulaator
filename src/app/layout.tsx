import type { Metadata, Viewport } from "next";
import Script from "next/script";
import "../styles/index.scss";

export const metadata: Metadata = {
    title: "Laua Viina Kalkulaator",
    description: "Mitteametlik isiklik hinnavõrdlus- ja veebiarendusprojekt. Ei ole seotud Livikoga.",
    icons: { icon: "/images/lauaviin.jpeg" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, interactiveWidget: "resizes-content", themeColor: "#d8282b" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
    return <html lang="et"><body><div id="root">{children}</div>
        {process.env.NODE_ENV === "production" && <Script
            id="cloudflare-web-analytics"
            type="module"
            src="https://static.cloudflareinsights.com/beacon.min.js"
            strategy="afterInteractive"
            data-cf-beacon='{"token":"4f5c5c5e00e24c15ba99dad84a7b492b"}'
        />}
    </body></html>;
}
