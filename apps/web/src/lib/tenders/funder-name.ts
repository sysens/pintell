import type { NoticeSource, TenderListItem } from '@pintell/contracts';

/** The fields that name a notice's funder. */
export type Funder = Pick<TenderListItem, 'source' | 'funderName'>;

/** At most this many letters fit the mark's tile at badge size. */
const MAX_LETTERS = 5;

/**
 * The name a notice's funder goes by. A bank Pintell syncs reads from the enum
 * labels (`label` picks the full or the short one); a funder an operator
 * entered by hand (`other`) goes by the name they gave, and only one entered
 * without a name falls back to the generic "Other funder".
 */
export function funderLabel(funder: Funder, label: (source: NoticeSource) => string): string {
  return funder.source === 'other' && funder.funderName !== null
    ? funder.funderName
    : label(funder.source);
}

/**
 * Letters for the mark of a funder Pintell holds no logo for: a short name
 * that already is an abbreviation ("UNDP", "IsDB") as written, otherwise the
 * initials of its capitalised words, so "OPEC Fund for International
 * Development" reads "OFID" and "Agence Française de Développement" "AFD".
 * Null when the name yields none, and the mark falls back to an icon.
 */
export function funderInitials(name: string): string | null {
  const words = name.split(/[^\p{L}\p{N}]+/u).filter((word) => word !== '');
  const [only] = words;
  if (words.length === 1 && only !== undefined && only.length <= MAX_LETTERS) {
    return /\p{Lu}/u.test(only) ? only : null;
  }
  const initials = words
    .filter((word) => /^\p{Lu}/u.test(word))
    .map((word) => word.charAt(0))
    .join('')
    .slice(0, MAX_LETTERS);
  return initials === '' ? null : initials;
}
