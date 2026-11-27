const DAY_MS = 86_400_000;
const DAYS_PER_YEAR = 365.25;
/**
 * Up to three years in a row have no leap day, so a span from one date to the
 * same date years later can be most of a day short of that many average
 * years: January 2017 to January 2020 is three years, not two.
 */
const SLACK_DAYS = 1;

export interface DatedPeriod {
  readonly startDate: string | null;
  readonly endDate: string | null;
}

/**
 * Whole years covered by dated engagements, overlapping ones merged (a
 * consultant on two contracts at once did not work two years in one). An
 * ongoing engagement counts to `today`; a row without a start says nothing
 * about time. Null when nothing is dated.
 */
export function coveredYears(periods: readonly DatedPeriod[], today: string): number | null {
  const todayMs = Date.parse(today);
  const spans = periods
    .flatMap((period): [number, number][] => {
      if (period.startDate === null) {
        return [];
      }
      const start = Date.parse(period.startDate);
      const end = period.endDate === null ? todayMs : Date.parse(period.endDate);
      return Number.isFinite(start) && Number.isFinite(end) && end >= start ? [[start, end]] : [];
    })
    .sort((left, right) => left[0] - right[0]);
  const first = spans[0];
  if (first === undefined) {
    return null;
  }
  let covered = 0;
  let [currentStart, currentEnd] = first;
  for (const [start, end] of spans.slice(1)) {
    if (start <= currentEnd) {
      currentEnd = Math.max(currentEnd, end);
    } else {
      covered += currentEnd - currentStart;
      currentStart = start;
      currentEnd = end;
    }
  }
  covered += currentEnd - currentStart;
  return Math.floor((covered / DAY_MS + SLACK_DAYS) / DAYS_PER_YEAR);
}
