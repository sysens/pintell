import { foldAccents } from './text.js';

/**
 * Folds a person's name to a comparable key.
 *
 * Latin transliterations of one Central Asian surname differ by convention, not
 * by person: the notice naming "Mirodil Khusanov" also carries
 * `m.xusanov@ihma.uz`. Folding `kh` -> `x`, `ph` -> `f` and dropping apostrophes
 * (`o'`/`oʻ`/`o`) is enough to stop one human appearing twice. Accents are
 * folded first, so "Müller" keys as "muller" rather than the legacy "m ller".
 * A heuristic only ever used to merge entries, never to invent an address.
 */
export function nameKey(raw: string): string {
  return foldAccents(raw)
    .replace(/['‘’`ʻʼ]/g, '')
    .replace(/[^a-z\s]/g, ' ')
    .replace(/kh/g, 'x')
    .replace(/ph/g, 'f')
    .split(/\s+/)
    .filter((token) => token !== '')
    .join(' ');
}

/** Name parts long enough to identify someone; initials are not. */
export function nameTokens(raw: string): Set<string> {
  return new Set(
    nameKey(raw)
      .split(' ')
      .filter((token) => token.length > 2),
  );
}

/** Whether two published names plausibly denote one person (they share a real name part). */
export function samePerson(left: string, right: string): boolean {
  const first = nameTokens(left);
  const second = nameTokens(right);
  for (const token of first) {
    if (second.has(token)) {
      return true;
    }
  }
  return false;
}
