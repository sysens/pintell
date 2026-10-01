const HOUR = 60;
const DAY = 24 * HOUR;

/**
 * Whether a cadence fits the cron grid: a divisor of an hour (every 5, 10,
 * 15, 20, 30 minutes) or whole hours dividing a day. Anything else would
 * drift against the hour and cannot keep its offset from the other schedules.
 */
export function isGridInterval(minutes: number): boolean {
  if (!Number.isInteger(minutes) || minutes < 1) {
    return false;
  }
  if (minutes <= HOUR) {
    return HOUR % minutes === 0;
  }
  return minutes % HOUR === 0 && DAY % minutes === 0;
}

/**
 * The minute past the hour a schedule's pattern starts at: `17 * * * *` → 17,
 * `1,16,31,46 * * * *` → 1, `*\/30 * * * *` → 0.
 */
export function patternOffset(pattern: string): number {
  const [minuteField = '0'] = pattern.trim().split(/\s+/);
  const first = /^(\d+)/.exec(minuteField);
  return first === null ? 0 : Number(first[1]) % HOUR;
}

/**
 * A five-field cron firing every `minutes` from `offsetMinute` past the hour
 * (legacy `*_INTERVAL_MINUTES`), so a retimed schedule keeps its place off
 * the others' grid: every 30 from :17 is `17,47 * * * *`, every 2 hours from
 * :34 is `34 *\/2 * * *`.
 */
export function intervalPattern(minutes: number, offsetMinute: number): string {
  if (!isGridInterval(minutes)) {
    throw new RangeError(`${String(minutes)} minutes does not divide an hour or a day`);
  }
  if (minutes <= HOUR) {
    const start = offsetMinute % minutes;
    const marks: number[] = [];
    for (let minute = start; minute < HOUR; minute += minutes) {
      marks.push(minute);
    }
    return `${marks.join(',')} * * * *`;
  }
  const hours = minutes / HOUR;
  const hourField = hours === 24 ? '0' : `*/${String(hours)}`;
  return `${String(offsetMinute % HOUR)} ${hourField} * * *`;
}
