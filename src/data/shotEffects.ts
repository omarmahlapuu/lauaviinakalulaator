// A playful visual effect, not an estimate of alcohol impairment.
export const shotBlur = (shots: number) => Number.isFinite(shots)
    ? Math.min(2.8, Math.floor(Math.max(0, shots)) * 0.35)
    : 0;
