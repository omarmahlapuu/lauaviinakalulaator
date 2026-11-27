export type Period = "today" | "week" | "all";
export type Leader = { nickname: string; score: number; bestCombo: number; mine: boolean };
const KEY = "lauaviin:player:nickname";
export const readNickname = () => { try { return localStorage.getItem(KEY) ?? localStorage.getItem("lauaviin:ninja:nickname") ?? ""; } catch { return ""; } };
export const rememberNickname = (value: string) => { try { localStorage.setItem(KEY, value); } catch { /* Private mode can disable storage. */ } };

export async function gameRequest<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
    const response = await fetch(`/api/${path}`, {
        method: body ? "POST" : "GET", credentials: "same-origin", cache: "no-store",
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
        signal: signal || AbortSignal.timeout(10_000),
    });
    let data;
    try { data = await response.json(); } catch { throw new Error("Edetabel pole praegu saadaval."); }
    if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "Edetabel pole praegu saadaval.");
    return data as T;
}
