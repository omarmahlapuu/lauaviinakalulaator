import type { Metadata } from "next";
import ClientApp from "../../ClientApp";

export const metadata: Metadata = { title: "Taara Kuningas | Laua Viina Kalkulaator" };
export default function Page() { return <ClientApp initialGame="tara" />; }
