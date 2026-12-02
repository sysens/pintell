/**
 * Which documents of a notice L3 reads, and the scans worth transcribing for
 * it, decided the same way (`selectNoticeDocuments`, `scansWorthReading`).
 */

/**
 * A document named as the tender's qualification criteria: "Section IV -
 * Eligibility and Qualification Criteria" (EBRD), "Section III - Evaluation
 * and Qualification Criteria" (World Bank), their Russian titles. It states
 * the firm's requirements L3 is there to read, and it is short.
 */
const QUALIFICATION_CRITERIA_NAME =
  /eligibility\s+and\s+qualification|evaluation\s+and\s+qualification|qualification\s+(?:criteria|requirements)|критери\S*\s+(?:правомочност|квалификац|оценк)|квалификационн\S*\s+(?:критери|требовани)/iu;

/** Whether any of a document's names (title, file name) names the qualification criteria. */
export function namesQualificationCriteria(names: readonly (string | null | undefined)[]): boolean {
  return names.some(
    (name) => name !== null && name !== undefined && QUALIFICATION_CRITERIA_NAME.test(name),
  );
}

/**
 * Slots of a reading the documents named as qualification criteria take
 * first. Not every slot: a tender that publishes the criteria in two
 * languages and two revisions must still leave room for its Terms of
 * Reference, which name the key experts.
 */
export const QUALIFICATION_CRITERIA_SLOTS = 2;

export interface ReadingCandidate {
  readonly id: string;
  /** `complianceDocumentRank`: the most relevant kind first. */
  readonly rank: number;
  /** Characters, or what a scan's pages are counted as. */
  readonly size: number;
  /** `namesQualificationCriteria` of its title and file name. */
  readonly qualificationCriteria: boolean;
}

/**
 * The candidates a reading of at most `max` documents takes, best first: up
 * to `QUALIFICATION_CRITERIA_SLOTS` named as qualification criteria, then the
 * rest by kind, then length (borrowers re-upload a file and the shorter copy
 * is normally the truncated parse), then id. Length alone chose the longest
 * annexes of an EBRD tender (drawings, specifications, an impact assessment,
 * 100k–400k characters each) over its 12k-character Section IV
 * (2026-12-02: three of twelve focus notices read for $2–6 each and none of
 * their requirements found).
 */
export function readingOrder<C extends ReadingCandidate>(
  candidates: readonly C[],
  max: number,
): { readonly selected: C[]; readonly skipped: C[] } {
  const ordered = [...candidates].sort(
    (a, b) => a.rank - b.rank || b.size - a.size || a.id.localeCompare(b.id),
  );
  const criteria = ordered
    .filter((candidate) => candidate.qualificationCriteria)
    .slice(0, QUALIFICATION_CRITERIA_SLOTS);
  const first = new Set(criteria);
  const all = [...criteria, ...ordered.filter((candidate) => !first.has(candidate))];
  return { selected: all.slice(0, max), skipped: all.slice(max) };
}
