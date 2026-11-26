export const POUR_DURATION = 12;
export const SHOT_THROW_START = 9;
export const SHOT_IMPACT_TIME = 9.6;
export const smooth = (time: number, start: number, end: number) => {
    const t = Math.max(0, Math.min(1, (time - start) / (end - start)));
    return t * t * (3 - 2 * t);
};

export const pourPose = (time: number) => {
    const unscrew = smooth(time, 0.3, 1.2);
    const park = smooth(time, 1.2, 2) * (1 - smooth(time, 5.8, 6.4));
    const recap = smooth(time, 6.4, 7);
    const tilt = smooth(time, 2.4, 3.3) * (1 - smooth(time, 5.2, 5.8));
    const drink = smooth(time, 7, 8.6);
    const fill = smooth(time, 3.3, 5.2) * (1 - smooth(time, 8.1, 8.9));
    const flow = smooth(time, 3.3, 3.45) * (1 - smooth(time, 5.05, 5.2));
    return {
        capLift: 0.35 * unscrew * (1 - recap),
        capPark: park,
        capTurn: Math.PI * 4 * (unscrew - recap),
        tilt,
        fill,
        flow,
        drink,
        toss: Math.max(0, Math.min(1, (time - SHOT_THROW_START) / (SHOT_IMPACT_TIME - SHOT_THROW_START))),
        impact: time >= SHOT_IMPACT_TIME,
        debris: Math.max(0, time - SHOT_IMPACT_TIME),
        glass: smooth(time, 0, 0.5) * (1 - smooth(time, 11, POUR_DURATION)),
        framing: smooth(time, 0, 0.5) * (1 - smooth(time, 11, POUR_DURATION)),
        phase: time < 0.3 ? "preparing" : time < 1.2 ? "unscrewing" : time < 2.4 ? "opening"
            : time < 3.3 ? "tilting" : time < 5.2 ? "pouring" : time < 5.8 ? "returning"
                : time < 6.4 ? "closing" : time < 7 ? "recapping" : time < SHOT_THROW_START ? "drinking" : time < SHOT_IMPACT_TIME ? "throwing" : "shattering",
    };
};
