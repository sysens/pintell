export const SECOND_MS = 1000;
export const MINUTE_MS = 60 * SECOND_MS;
export const DAY_MS = 24 * 60 * MINUTE_MS;

export interface TimeLeft {
  /** Milliseconds until the deadline; 0 once it has passed. */
  totalMs: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

/** Unit suffixes supplied by the app's translations, e.g. `{ day: 'd', hour: 'h', ... }`. */
export interface CountdownUnits {
  day: string;
  hour: string;
  minute: string;
  second: string;
}

/** Splits the time between `nowMs` and `deadlineMs` into whole units, floored at zero. */
export function timeLeft(deadlineMs: number, nowMs: number): TimeLeft {
  const totalMs = Math.max(0, deadlineMs - nowMs);
  const totalSeconds = Math.floor(totalMs / SECOND_MS);
  return {
    totalMs,
    days: Math.floor(totalSeconds / 86_400),
    hours: Math.floor((totalSeconds % 86_400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
  };
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * `3d 04h 12m` above a day, `04h 12m 09s` below it. Seconds only appear in the
 * last day, where they are the digits that move; above that they are noise.
 */
export function formatTimeLeft(parts: TimeLeft, units: CountdownUnits): string {
  const hours = `${pad(parts.hours)}${units.hour}`;
  const minutes = `${pad(parts.minutes)}${units.minute}`;
  if (parts.days > 0) {
    return `${String(parts.days)}${units.day} ${hours} ${minutes}`;
  }
  return `${hours} ${minutes} ${pad(parts.seconds)}${units.second}`;
}
