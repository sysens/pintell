/**
 * The budget slider's stops in USD: fine steps where most notices sit, coarse
 * ones above. The first stop is "no lower bound" and the last "and above", so
 * a range the slider leaves at its ends filters nothing.
 */
export const BUDGET_STOPS = [
  0, 10_000, 25_000, 50_000, 75_000, 100_000, 150_000, 200_000, 300_000, 500_000, 750_000,
  1_000_000, 1_500_000, 2_000_000, 3_000_000, 5_000_000, 7_500_000, 10_000_000, 15_000_000,
  20_000_000,
] as const;

/** Index of the last stop, the slider's "and above". */
export const BUDGET_TOP = BUDGET_STOPS.length - 1;

/** The USD amount at a stop; out-of-range indices clamp to the ends. */
export function budgetAt(stop: number): number {
  return BUDGET_STOPS[Math.min(Math.max(stop, 0), BUDGET_TOP)] ?? 0;
}

/**
 * Slider positions for a budget range. An amount between stops (a hand-edited
 * URL) widens to the neighbouring stop rather than narrowing the range.
 */
export function budgetToStops(min: number | undefined, max: number | undefined): [number, number] {
  const low = min === undefined ? 0 : BUDGET_STOPS.findLastIndex((stop) => stop <= min);
  const found = max === undefined ? -1 : BUDGET_STOPS.findIndex((stop) => stop >= max);
  const high = found === -1 ? BUDGET_TOP : found;
  return [Math.max(low, 0), Math.max(high, low)];
}

/** The range for slider positions: the first stop has no lower bound, the last no upper one. */
export function stopsToBudget(
  low: number,
  high: number,
): { budgetMin: number | undefined; budgetMax: number | undefined } {
  return {
    budgetMin: low <= 0 ? undefined : budgetAt(low),
    budgetMax: high >= BUDGET_TOP ? undefined : budgetAt(high),
  };
}
