const KEY = "lauaviin:sneaky:best";
export function readSneakyBest() {
    try { const value = Number(localStorage.getItem(KEY)); return Number.isSafeInteger(value) && value >= 0 ? value : 0; }
    catch { return 0; }
}
export function saveSneakyBest(score: number) {
    const best = Math.max(readSneakyBest(), Number.isSafeInteger(score) && score >= 0 ? score : 0);
    try { localStorage.setItem(KEY, String(best)); } catch { /* Storage can be unavailable in private mode. */ }
    return best;
}
