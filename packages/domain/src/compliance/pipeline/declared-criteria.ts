import type { RequirementDraft } from '@pintell/contracts';

import { canonical } from '../../text/canonical.js';
import { criterionFingerprint } from '../fingerprint.js';

/**
 * Two rows of one criteria table that a reading wrote as the same yes or no.
 *
 * A criterion no profile field can decide is a yes or no the bidder declares,
 * keyed by the criterion's own key: `specific_experience == true`. Section IV
 * of an EBRD tender has several such rows under one key: "key activities"
 * (3.2) and "ESHS management experience" (5.2) both came back as that tree,
 * one fingerprint, so the ledger kept the first and dropped the other as the
 * same criterion read twice (EBRD-43047855, 2026-12-03). They are not: the
 * vendor answers each, and the answer is filed by key.
 *
 * So, within one document named as the qualification criteria, a second such
 * row with another quote keeps its place under a key of its own, named from
 * the words of its quote: the quote is the document's own sentence, the same
 * in every reading, so the key, the `criterion_id` made from it and the
 * vendor's answer filed under that survive a re-read; a label, reworded by
 * every reading, would not. The same holds when another document's row came
 * first (`separateDeclaration`). Elsewhere the rule stands: a Terms of
 * Reference restating a licence in two chapters is one criterion, and so is a
 * row a document restates after the criteria stated it.
 */

/** What the pass holds for a fingerprint: the canonical quote and the document of its row. */
interface HeldCriterion {
  readonly quote: string;
  readonly documentId: string | null;
}

/** The criteria one pass has accepted, one row per criterion (`ExtractionLedger`). */
export class CriteriaSeen {
  readonly #held = new Map<string, HeldCriterion>();

  /** `criteriaDocuments`: the ids of the documents named as the qualification criteria. */
  constructor(private readonly criteriaDocuments: ReadonlySet<string>) {}

  /**
   * The row to keep for `draft`, read from `documentId`: itself when the pass
   * holds no row of its fingerprint (or `replaces` says it takes the place of
   * one), the same criterion under a key of its own when a criteria table
   * states two as one yes or no (`separateDeclaration`), or null when it is a
   * criterion the pass already holds.
   */
  admit(
    draft: RequirementDraft,
    documentId: string | null,
    replaces: boolean,
  ): RequirementDraft | null {
    const held = this.#held.get(criterionFingerprint(draft.key, draft.expression));
    const kept =
      held === undefined || replaces
        ? draft
        : separateDeclaration(draft, documentId, held, this.criteriaDocuments, (fingerprint) =>
            this.#held.has(fingerprint),
          );
    if (kept !== null) {
      this.#held.set(criterionFingerprint(kept.key, kept.expression), {
        quote: canonical(kept.evidenceQuote),
        documentId,
      });
    }
    return kept;
  }
}

/** Words that name no criterion: who must meet it, and the grammar around it. */
const FILLER = new Set(
  (
    'a an the of to in on at by for with and or as be is are was were been that this these those ' +
    'which such its their it shall must should will may can not no any all each other than from ' +
    'participant participants bidder bidders tenderer consultant contractor applicant least'
  ).split(' '),
);

/** At most six words of the name, and 50 characters, so a numbered key still fits the pattern. */
const KEY_WORDS = 6;
const KEY_CHARS = 50;

/**
 * `other:` and the quote's first telling words in snake case, within the key
 * pattern (`other:[a-z][a-z0-9_]{1,56}`): "A Participant shall demonstrate
 * experience with the satisfactory execution of key ESHS measures" is
 * `other:demonstrate_experience_satisfactory_execution_key`.
 */
function quoteKey(quote: string): string {
  const words = (
    canonical(quote)
      .toLowerCase()
      .match(/[a-z][a-z0-9]*/g) ?? []
  ).filter((word) => word.length > 2 && !FILLER.has(word));
  let name = '';
  for (const word of words.slice(0, KEY_WORDS)) {
    const next = name === '' ? word : `${name}_${word}`;
    if (next.length > KEY_CHARS) {
      break;
    }
    name = next;
  }
  return `other:${name.length >= 2 ? name : 'declared_criterion'}`;
}

/**
 * The row to keep for `draft`, whose fingerprint the ledger already holds as
 * `held`: `draft` under a key of its own when it is a declared row of a
 * criteria document with another quote than the held row, and the held row
 * comes from that document or from one not named as the criteria; else null
 * (the same criterion, dropped as before). `taken` says whether a fingerprint
 * is held.
 *
 * The second case: Section VI states what a key expert must have ("Project
 * Manager - experience in managing similar contracts"), a reading wrote it as
 * the firm's `specific_experience == true`, and Section IV's own row 3.3 of the
 * same tree, read after it, was dropped (EBRD-42568721, 2026-12-03). A row of
 * the criteria is never lost to another document's row.
 */
function separateDeclaration(
  draft: RequirementDraft,
  documentId: string | null,
  held: HeldCriterion,
  criteriaDocuments: ReadonlySet<string>,
  taken: (fingerprint: string) => boolean,
): RequirementDraft | null {
  // A yes or no the bidder declares under the criterion's own key.
  const tree = draft.expression;
  const heldByOtherCriteria =
    held.documentId !== documentId &&
    held.documentId !== null &&
    criteriaDocuments.has(held.documentId);
  if (
    tree.kind !== 'scalar' ||
    tree.key !== draft.key ||
    typeof tree.value !== 'boolean' ||
    documentId === null ||
    !criteriaDocuments.has(documentId) ||
    heldByOtherCriteria ||
    canonical(draft.evidenceQuote) === held.quote
  ) {
    return null;
  }
  const base = quoteKey(draft.evidenceQuote);
  for (let suffix = 1; suffix <= 9; suffix += 1) {
    const key = suffix === 1 ? base : `${base}_${String(suffix)}`;
    const expression = { ...tree, key };
    if (!taken(criterionFingerprint(key, expression))) {
      return { ...draft, key, expression };
    }
  }
  return null;
}
