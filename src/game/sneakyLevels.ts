export const SNEAKY_BASE_LEVELS = [
    { id: "living", name: "Elutuba", activity: "Tema diivanil. Sina täiesti märkamatult.", seconds: 30, target: 3, away: 3.1, warning: 1.2, fake: 0.12, color: 0xf1f4f2 },
    { id: "cleaning", name: "Koristuspäev", activity: "Teises toas undab tolmuimeja.", seconds: 30, target: 3, away: 2.95, warning: 1.15, fake: 0.15, color: 0xeff2f6 },
    { id: "kitchen", name: "Köök", activity: "Nõud ei pese end ise.", seconds: 30, target: 4, away: 2.8, warning: 1.1, fake: 0.18, color: 0xeaf2f1 },
    { id: "garden", name: "Aed", activity: "Peenrad vajavad tähelepanu.", seconds: 30, target: 5, away: 2.5, warning: 1.0, fake: 0.22, color: 0xe0eff3 },
    { id: "car", name: "Autos", activity: "Sina oled reisija. Tema juhib.", seconds: 28, target: 6, away: 2.2, warning: 0.9, fake: 0.25, color: 0xe2edf2 },
    { id: "grocery", name: "Toidupood", activity: "Ostunimekiri läheb aina pikemaks.", seconds: 28, target: 7, away: 1.95, warning: 0.8, fake: 0.28, color: 0xf1f3f4 },
    { id: "birthday", name: "Ema sünnipäev", activity: "Ämm on ka lauas. Palju õnne.", seconds: 26, target: 8, away: 1.7, warning: 0.72, fake: 0.3, color: 0xf6edf0 },
] as const;
export const SNEAKY_DIFFICULTY_MULTIPLIER = 1.5;
export const SNEAKY_V4_LEVELS = SNEAKY_BASE_LEVELS.map(level => ({ ...level, target: Math.ceil(level.target * SNEAKY_DIFFICULTY_MULTIPLIER) }));
const goals = [10, 13, 15, 18, 20, 23, 25];
const timers = [30, 36, 40, 44, 48, 54, 60];
export const SNEAKY_LEVELS = SNEAKY_BASE_LEVELS.map((level, index) => ({ ...level, target: goals[index], seconds: timers[index] }));
export type SneakySetting = typeof SNEAKY_LEVELS[number]["id"];
export const SNEAKY_WARNINGS = {
    living: { head: "Ta pöördub…", steps: "Sammud…", door: "Ukselink liigub…" },
    cleaning: { head: "Ta pöördub…", steps: "Tolmuimeja jäi vait…", door: "Ta peatub…" },
    kitchen: { head: "Ta vaatab üle õla…", steps: "Vesi jäi vait…", door: "Ta sirutub…" },
    garden: { head: "Ta tõstab pilgu…", steps: "Sammud peenra kõrval…", door: "Värav liigub…" },
    car: { head: "Ta vaatab sinu poole…", steps: "Ta vaatab sinu poole…", door: "Ta vaatab sinu poole…" },
    grocery: { head: "Ta pöördub…", steps: "Ta tuleb lähemale…", door: "Käru peatus…" },
    birthday: { head: "Ta vaatab sinu poole…", steps: "Keegi tõuseb lauast…", door: "Ämm tõstab pilgu…" },
} as const;
export const SNEAKY_TOTAL_SHOTS = SNEAKY_LEVELS.reduce((total, level) => total + level.target, 0);
export const SNEAKY_MAX_SECONDS = SNEAKY_LEVELS.reduce((total, level) => total + level.seconds, 0);
export const SNEAKY_CAMPAIGN_VERSION = 5;
// Historical score submissions must keep their original six-level rules.
export const SNEAKY_LEGACY_LEVELS = [
    { seconds: 30, target: 3 }, { seconds: 30, target: 4 }, { seconds: 30, target: 5 },
    { seconds: 28, target: 6 }, { seconds: 28, target: 7 }, { seconds: 26, target: 8 },
] as const;
