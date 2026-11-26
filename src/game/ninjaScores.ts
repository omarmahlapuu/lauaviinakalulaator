const KEY = "lauaviin:ninja:best";
export const readNinjaBest = () => {
    try {
        const value = Number(localStorage.getItem(KEY));
        return Number.isSafeInteger(value) && value >= 0 ? value : 0;
    } catch { return 0; }
};
export const saveNinjaBest = (score:number) => {
    const best = Math.max(readNinjaBest(), Number.isSafeInteger(score) && score >= 0 ? score : 0);
    try { localStorage.setItem(KEY, String(best)); } catch { /* Private browsing can disable storage. */ }
    return best;
};
