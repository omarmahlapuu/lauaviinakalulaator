"use client";

import dynamic from "next/dynamic";
import type { GameId } from "../types";

const App = dynamic(() => import("../App"), { ssr: false });
export default function ClientApp({ initialGame, initialMenu }: { initialGame?: GameId; initialMenu?: boolean }) { return <App initialGame={initialGame} initialMenu={initialMenu} />; }
