const DAY_MS = 86_400_000;

/** The calendar day (`2026-09-25`) an instant falls on in `timeZone`. */
export function dayKey(instant: string | number, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(instant));
}

export type DayLabel = 'today' | 'yesterday' | 'earlier';

export interface DayGroup<Item> {
  /** The calendar day in the reader's zone. */
  day: string;
  label: DayLabel;
  /** An instant on that day, for formatting the heading of an earlier day. */
  at: string;
  items: Item[];
}

/**
 * Items grouped under the day they were created in the reader's time zone,
 * keeping the feed's order (newest first). "Today" and "yesterday" are the
 * reader's days, not UTC's: a notice at 01:00 in Tashkent is today there.
 */
export function groupByDay<Item extends { createdAt: string }>(
  items: readonly Item[],
  now: number,
  timeZone: string,
): DayGroup<Item>[] {
  const today = dayKey(now, timeZone);
  const yesterday = dayKey(now - DAY_MS, timeZone);
  const groups: DayGroup<Item>[] = [];
  for (const item of items) {
    const day = dayKey(item.createdAt, timeZone);
    const last = groups.at(-1);
    if (last?.day === day) {
      last.items.push(item);
      continue;
    }
    groups.push({
      day,
      label: day === today ? 'today' : day === yesterday ? 'yesterday' : 'earlier',
      at: item.createdAt,
      items: [item],
    });
  }
  return groups;
}
