import type { Metadata, Viewport } from "next";
import "../styles/index.scss";

export const metadata: Metadata = {
    title: "Laua Viina Kalkulaator",
    description: "Mitteametlik isiklik hinnavõrdlus- ja veebiarendusprojekt. Ei ole seotud Livikoga.",
    icons: { icon: "/images/lauaviin.jpeg" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, interactiveWidget: "resizes-content", themeColor: "#d8282b" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
    return <html lang="et"><body><div id="root">{children}</div></body></html>;
}
