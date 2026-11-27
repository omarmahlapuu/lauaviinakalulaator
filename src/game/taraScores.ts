const KEY = "lauaviin:tara:best";
export function readTaraBest() {
    try { const value = Number(localStorage.getItem(KEY)); return Number.isSafeInteger(value) && value >= 0 ? value : 0; }
    catch { return 0; }
}
export function saveTaraBest(score: number) {
    const best = Math.max(readTaraBest(), Number.isSafeInteger(score) && score >= 0 ? score : 0);
    try { localStorage.setItem(KEY, String(best)); } catch { /* Private browsing may disable storage. */ }
    return best;
}
