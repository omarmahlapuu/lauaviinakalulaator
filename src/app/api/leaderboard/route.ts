import type { NextRequest } from "next/server";
import { gameApi } from "../../../server/api";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: NextRequest) { return gameApi(request, "leaders"); }
