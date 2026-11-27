"use client";

import dynamic from "next/dynamic";
import type { GameId } from "../types";
import AgeGate from "../components/AgeGate";

const App = dynamic(() => import("../App"), { ssr: false });
export default function ClientApp({ initialGame, initialMenu }: { initialGame?: GameId; initialMenu?: boolean }) { return <AgeGate><App initialGame={initialGame} initialMenu={initialMenu} /></AgeGate>; }
