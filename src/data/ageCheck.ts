export type AgeChoice = "pending" | "adult" | "minor";
export const AGE_SESSION_KEY = "lauaviin:age-check";

export function readAgeChoice(): AgeChoice {
    try {
        const value = sessionStorage.getItem(AGE_SESSION_KEY);
        return value === "adult" || value === "minor" ? value : "pending";
    } catch { return "pending"; }
}

export function rememberAgeChoice(choice: AgeChoice) {
    try {
        if (choice === "pending") sessionStorage.removeItem(AGE_SESSION_KEY);
        else sessionStorage.setItem(AGE_SESSION_KEY, choice);
    } catch { /* The current page still works when browser storage is blocked. */ }
}
