import type { Metadata } from "next";
import ClientApp from "../ClientApp";

export const metadata: Metadata = { title: "Minimängud | Laua Viina Kalkulaator" };
export default function Page() { return <ClientApp initialMenu />; }
