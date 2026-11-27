import type { Metadata } from "next";
import ClientApp from "../../ClientApp";

export const metadata: Metadata = { title: "Vahele jäid! | Laua Viina Kalkulaator" };
export default function Page() { return <ClientApp initialGame="sneaky" />; }
