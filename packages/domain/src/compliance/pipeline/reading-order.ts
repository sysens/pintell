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
 * Documents named as the qualification criteria a reading takes besides its
 * `max`: the longest such (the fullest copy, as for any document). They are
 * short (9k–16k characters on EBRD), so reading one costs little, and it takes
 * no slot from the Terms of Reference and annexes that name the key experts.
 * Taking a slot instead (2026-12-02) cost two of nine EBRD notices an annex.
 * Of its language copies the preferred one is read (`copyPreference`); another
 * copy (a revision) competes as any document.
 */
export const QUALIFICATION_CRITERIA_EXTRA = 1;

/** A language a file name marks between separators: `(RU)`, `_rus`, `ENG`, `- R`, `рус`. */
const LANGUAGE_MARK =
  /(^|[\s_\-().[\]])(ru|rus|russian|r|en|eng|english|рус|русский|англ|английский)(?=[\s_\-().[\]]|$)/giu;
const SEPARATORS = /[\s_\-().[\]]+/gu;
const ENGLISH_MARKS: ReadonlySet<string> = new Set(['en', 'eng', 'english', 'англ', 'английский']);

/**
 * Cyrillic letters drawn like a Latin one, as the key (lower case) holds them;
 * each maps to the Latin letter its capital or small form looks like (В is B,
 * Н is H). A borrower typed "(С)" in Cyrillic in one copy's name and "(C)" in
 * Latin in the other's, and the two were read as different documents: both
 * copies of the criteria were read, and three requirements came out twice
 * (EBRD-44736267, 2026-12-02).
 */
const CYRILLIC_LOOKALIKES = new Map<string, string>([
  ['\u{0430}', 'a'],
  ['\u{0432}', 'b'],
  ['\u{0435}', 'e'],
  ['\u{0456}', 'i'],
  ['\u{0458}', 'j'],
  ['\u{043A}', 'k'],
  ['\u{043C}', 'm'],
  ['\u{043D}', 'h'],
  ['\u{043E}', 'o'],
  ['\u{0440}', 'p'],
  ['\u{0441}', 'c'],
  ['\u{0455}', 's'],
  ['\u{0442}', 't'],
  ['\u{0443}', 'y'],
  ['\u{0445}', 'x'],
]);
const CYRILLIC_LOOKALIKE_RE = new RegExp(`[${[...CYRILLIC_LOOKALIKES.keys()].join('')}]`, 'gu');

/** A file name with its language marks taken out, whether it had any, and the last one's language. */
export interface LanguageCopy {
  readonly key: string;
  readonly marked: boolean;
  /** The language its last mark names; null when it has none. */
  readonly language: 'en' | 'ru' | null;
}

/**
 * What a document's file name says it is a language copy of: the name without
 * its extension, its language marks and the separators around them, so
 * "VI - Requirements (RU).docx" and "VI - Requirements (EN).docx", or
 * "…(W) - R.docx" and "…(W).docx", give one key. Its Cyrillic look-alikes of
 * Latin letters are folded (`CYRILLIC_LOOKALIKES`), after the marks are found:
 * "рус" is a mark, read as "pyc" it would not be. The key only groups copies;
 * nothing shows it. `names` is title, then file name; the file name decides
 * when there is one. Null without a name.
 */
export function languageCopy(names: readonly (string | null | undefined)[]): LanguageCopy | null {
  const name = names.filter((entry): entry is string => (entry ?? '').trim() !== '').at(-1);
  if (name === undefined) return null;
  const stem = name.toLocaleLowerCase('en').replace(/\.[a-z0-9]{2,5}$/u, '');
  const marks = [...stem.matchAll(LANGUAGE_MARK)].map((match) => match[2] ?? '');
  const unmarked = stem.replace(LANGUAGE_MARK, '$1');
  const key = unmarked
    .replace(SEPARATORS, ' ')
    .trim()
    .replace(CYRILLIC_LOOKALIKE_RE, (letter) => CYRILLIC_LOOKALIKES.get(letter) ?? letter);
  const last = marks.at(-1);
  const language = last === undefined ? null : ENGLISH_MARKS.has(last) ? 'en' : 'ru';
  return key === '' ? null : { key, marked: marks.length > 0, language };
}

/**
 * Which copy of a document is read: the English one, then one without a mark
 * (a borrower marks the translation, "…_R_v1.0" beside "…_v1.0"), then the
 * Russian one. Read alone, a Russian Section VI gave the model far fewer of
 * the experts its English copy states (2026-12-02, EBRD-36513076: one of six).
 */
function copyPreference(copy: LanguageCopy | null | undefined): number {
  if (copy?.language === 'en') return 0;
  return copy?.language === 'ru' ? 2 : 1;
}

export interface ReadingCandidate {
  readonly id: string;
  /** `complianceDocumentRank`: the most relevant kind first. */
  readonly rank: number;
  /** Characters, or what a scan's pages are counted as. */
  readonly size: number;
  /** `namesQualificationCriteria` of its title and file name. */
  readonly qualificationCriteria: boolean;
  /** `languageCopy` of its names; null when it has none. */
  readonly copy?: LanguageCopy | null;
  /** `documentRoles(names).requirementsSection`: read before the other documents of its kind. */
  readonly requirementsSection?: boolean;
  /** `documentRoles(names).study`: read only when the notice has nothing else. */
  readonly study?: boolean;
}

/**
 * Every candidate but the language copies of the preferred one
 * (`copyPreference`), in the order given: one document in Russian and in
 * English is read once. Copies are told apart only by a name a language mark
 * makes different, never by two files sharing one plain name.
 */
function withoutLanguageCopies<C extends ReadingCandidate>(
  ordered: readonly C[],
): { readonly kept: C[]; readonly copies: C[] } {
  const groups = new Map<string, C[]>();
  for (const candidate of ordered) {
    const key = candidate.copy?.key;
    if (key !== undefined) groups.set(key, [...(groups.get(key) ?? []), candidate]);
  }
  const copies = new Set<C>();
  for (const members of groups.values()) {
    // `toSorted` is stable: among equals, the order given (kind, then length) decides.
    const [chosen] = members.toSorted((a, b) => copyPreference(a.copy) - copyPreference(b.copy));
    for (const member of members) {
      if (member !== chosen && (member.copy?.marked === true || chosen?.copy?.marked === true)) {
        copies.add(member);
      }
    }
  }
  return {
    kept: ordered.filter((candidate) => !copies.has(candidate)),
    copies: ordered.filter((candidate) => copies.has(candidate)),
  };
}

/**
 * The candidates a reading takes, best first: the document named as the
 * qualification criteria (`QUALIFICATION_CRITERIA_EXTRA`, besides `max`), then
 * at most `max` more by kind, then length (borrowers re-upload a file and the
 * shorter copy is normally the truncated parse), then id; one language copy of
 * each document (2026-12-02: six of twelve EBRD focus notices read Section VI
 * in Russian and in English, and listed every expert twice). Length alone chose the longest
 * annexes of an EBRD tender (drawings, specifications, an impact assessment,
 * 100k–400k characters each) over its 12k-character Section IV
 * (2026-12-02: three of twelve focus notices read for $2–6 each and none of
 * their requirements found). Within a kind, the requirements section comes
 * first; a study (`documentRoles`) is read only when the notice holds nothing
 * else, not even the criteria (2026-12-03: impact assessments gave the
 * supervision consultant's staff as the bidder's, and drawings nothing).
 */
export function readingOrder<C extends ReadingCandidate>(
  candidates: readonly C[],
  max: number,
): { readonly selected: C[]; readonly skipped: C[] } {
  const { kept: ordered, copies } = withoutLanguageCopies(
    [...candidates].sort(
      (a, b) =>
        a.rank - b.rank ||
        Number(b.requirementsSection === true) - Number(a.requirementsSection === true) ||
        b.size - a.size ||
        a.id.localeCompare(b.id),
    ),
  );
  const criteria = ordered
    .filter((candidate) => candidate.qualificationCriteria)
    .slice(0, QUALIFICATION_CRITERIA_EXTRA);
  const first = new Set(criteria);
  const rest = ordered.filter((candidate) => !first.has(candidate));
  const documents = rest.filter((candidate) => candidate.study !== true);
  const studies = rest.filter((candidate) => candidate.study === true);
  // Studies only for a notice that holds nothing else.
  const pool = documents.length > 0 || criteria.length > 0 ? documents : studies;
  return {
    selected: [...criteria, ...pool.slice(0, max)],
    skipped: [...pool.slice(max), ...(pool === studies ? [] : studies), ...copies],
  };
}
