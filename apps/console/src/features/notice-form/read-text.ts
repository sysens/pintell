export { richTextOrNull, textOrNull } from '@/features/expert-form/to-body';

/** Separators an operator may type inside a number: spaces (`\s` includes no-break ones), `_`. */
const SPACING = /[\s_]/gu;
/** `1,234,567.50`: commas that only group thousands. */
const GROUPED = /^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/u;
const PLAIN = /^\d+(?:\.\d+)?$/u;

export type ReadNumber = { ok: true; value: number | null } | { ok: false };

/**
 * A typed amount: empty is null; `1 500 000`, `1,500,000.50` and `1500000,5` are read;
 * anything else (letters, a sign, two decimal marks) is refused rather than guessed.
 */
export function readNumber(text: string): ReadNumber {
  const compact = text.replace(SPACING, '');
  if (compact === '') {
    return { ok: true, value: null };
  }
  const normal = GROUPED.test(compact) ? compact.replace(/,/gu, '') : compact.replace(',', '.');
  return PLAIN.test(normal) ? { ok: true, value: Number(normal) } : { ok: false };
}

/** Collects the keys of numbers that could not be read; those are sent as null. */
export interface NumberReader {
  read: (text: string, problemKey: string) => number | null;
  readonly unreadable: readonly string[];
}

export function numberReader(): NumberReader {
  const unreadable: string[] = [];
  return {
    unreadable,
    read: (text, problemKey) => {
      const parsed = readNumber(text);
      if (!parsed.ok) {
        unreadable.push(problemKey);
        return null;
      }
      return parsed.value;
    },
  };
}

/** A list typed one entry per line: trimmed, blank lines dropped, repeats kept once. */
export function readLines(text: string): string[] {
  const seen = new Set<string>();
  for (const line of text.split(/\r?\n/u)) {
    const trimmed = line.trim();
    if (trimmed !== '') {
      seen.add(trimmed);
    }
  }
  return [...seen];
}

/** A date input's value, or null when it is empty. */
export const dateOrNull = (value: string): string | null => (value === '' ? null : value);

export function yesNo(value: 'yes' | 'no' | null): boolean | null {
  return value === null ? null : value === 'yes';
}
