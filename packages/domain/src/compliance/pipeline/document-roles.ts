/**
 * What a document's names (title, file name) say it is, for the reading order
 * (`readingOrder`).
 *
 * An EBRD tender links thirty-odd files, and every annex is linked as Terms of
 * Reference, so length alone picked what L3 read. The longest were impact
 * studies, drawings and site investigations; on 2026-12-03 they gave the seven
 * open EBRD notices no requirement and no position of the bidder's team, only
 * the staff of the supervision consultant an impact assessment names (six rows,
 * EBRD-43047855 and EBRD-43048406). Two notices read three specifications and
 * left Section VI, the requirements themselves, unread.
 */

/** The Section VI (or VII) requirements of a bidding document, or Terms of Reference, by name. */
const REQUIREMENTS_SECTION =
  /(?:^|[\s_-])(?:section\s+)?vii?\s*[-–—_.:]?\s*(?:works['’]?\s+|schedule\s+of\s+)?requirements|раздел\s+vii?(?![a-zа-я])|terms\s+of\s+reference|техническое\s+задание/iu;

/** A part of it: an annex, a numbered part, a drawing. */
const ATTACHMENT = /annex|приложени|(?<![a-z])part\s*\d|drawing|чертеж/iu;

/**
 * A study of the project rather than what it asks of the bidder: an
 * environmental and social assessment or plan, a resettlement or engagement
 * plan, a drawing or diagram, a site investigation. Letters around the short
 * names are checked by hand: `_` counts as a word character, so `\b` misses
 * "ESIA_SWP-03".
 */
const STUDY =
  /(?<![a-z])(?:esia|esmp|esap|larp|lalrp)(?![a-z])|environmental\s+(?:and\s+social\s+)?(?:impact\s+)?assessment|impact\s+assessment|resettlement|stakeholder\s+engagement|овос|оценк\S*\s+воздейств|экологическ\S*\s+(?:оценк|экспертиз)|drawings?|чертеж|diagram|layout|geolog|topograph|топограф|survey\s+report|investigations?\s+report/iu;

/** Terms of Reference or a request for proposals: never a study, whatever else its name says. */
const TERMS =
  /terms\s+of\s+reference|(?<![a-z])tor(?![a-z])|техническ\S*\s+задани|request\s+for\s+proposals?|(?<![a-z])rfp(?![a-z])/iu;

export interface DocumentRoles {
  /** The requirements section or Terms of Reference itself, not a part of it: read first. */
  readonly requirementsSection: boolean;
  /** A study, drawing or investigation: read only when the notice has nothing else. */
  readonly study: boolean;
}

/** `DocumentRoles` from a document's title and file name. */
export function documentRoles(names: readonly (string | null | undefined)[]): DocumentRoles {
  const named = names.filter((name): name is string => (name ?? '').trim() !== '');
  const requirementsSection = named.some(
    (name) => REQUIREMENTS_SECTION.test(name) && !ATTACHMENT.test(name),
  );
  const study =
    !requirementsSection &&
    named.some((name) => STUDY.test(name)) &&
    !named.some((name) => TERMS.test(name));
  return { requirementsSection, study };
}
