/**
 * The per-call half of the prompt. It sits in the user turn, after the cache
 * breakpoint, because it varies — interpolating any of it into the system
 * prompt would void the cached prefix for every call after it.
 */

import { answerCarries, type ExtractionAnswer } from './output-schema.js';

export const SOURCE_KINDS = ['notice_body', 'document', 'document_chunk'] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];

const NOTICE_TASK = `Below is the body of a procurement notice. Return every qualification criterion the text itself states.

This is the notice, not the bidding document. Most notices state no criterion at all and point at a section of a document that is not shown to you; for those, return an empty list. "Qualification requirements are set out in Section III" states no requirement.`;

const DOCUMENT_TASK = `Below is the complete text of a tender document — a Terms of Reference or bidding document — that a procurement notice linked to. Extract the qualification criteria, expert positions, evaluation criteria and required documents it states.`;

const CHUNK_TASK = `Below is an extract from a tender document — a Terms of Reference or bidding document — that a procurement notice linked to. It is one part of a longer document and may begin or end mid-section.

Extract what is stated in THIS extract only. Do not complete a sentence that is cut off at either end, and do not restate a criterion you can only infer from a heading whose text is not here: quote what is present or return nothing.`;

const ALREADY_KNOWN = `ALREADY EXTRACTED — DO NOT RETURN THESE
Earlier layers have already read the following criteria for this tender:
{keys}
Do not return them again in any form, however the text phrases them. Return only what they did not reach.`;

/**
 * Relative periods, handled like L1: a printed year range always wins, and
 * with no publication year the condition is dropped rather than computed from
 * today — a 2019 notice read in 2026 would otherwise exclude every contract
 * that qualified. Documents never get the arithmetic: the result would be a
 * number that appears nowhere in the text and so cannot be quoted.
 */
const WITH_YEAR = `TIME PERIODS
This notice was published in {year}. Where it requires work "within the last N years" and prints no year range, the earliest qualifying year is {year} - N + 1. Where it prints a range such as "(2016-2025)", use the printed range instead: the borrower already did the arithmetic and its answer governs.`;

const WITHOUT_YEAR = `TIME PERIODS
The publication year is not known. Where the text requires work "within the last N years" and prints no explicit year range, omit the year condition entirely rather than computing it from today's date. Where it prints a range such as "(2016-2025)", use the printed range.`;

const NO_SUMMARY = `This call does not ask for a scope summary.`;

export interface InstructionInput {
  kind: SourceKind;
  excludeKeys: ReadonlySet<string>;
  /** Publication year of the notice; used for notice bodies only. */
  referenceYear: number | null;
  withScopeSummary: boolean;
  chunk: { index: number; total: number } | null;
  /** What is asked of the text; everything when omitted. */
  answer?: ExtractionAnswer;
}

/**
 * Assembled in a fixed order with sorted keys: the instruction is part of what
 * a prompt version identifies, so the same inputs must produce the same bytes.
 */
export function buildInstruction(input: InstructionInput): string {
  const answer = input.answer ?? 'all';
  const parts = [taskFor(input)];
  // Only an answer that returns requirements can return one again.
  if (input.excludeKeys.size > 0 && answerCarries(answer, 'requirements')) {
    const keys = [...input.excludeKeys]
      .sort()
      .map((key) => `  - ${key}`)
      .join('\n');
    parts.push(ALREADY_KNOWN.replace('{keys}', keys));
  }
  // The periods are a requirement tree's arithmetic; the selection answer writes no tree.
  if (answer !== 'selection') {
    const year = input.kind === 'notice_body' ? input.referenceYear : null;
    parts.push(year === null ? WITHOUT_YEAR : WITH_YEAR.replaceAll('{year}', String(year)));
  }
  const only = ONLY[answer];
  if (only !== null) {
    parts.push(only);
  }
  if (answerCarries(answer, 'scopeSummary') && !input.withScopeSummary) {
    parts.push(NO_SUMMARY);
  }
  return parts.join('\n\n');
}

/**
 * For a reading that wants the team alone. The answer's shape has no other
 * list, so this says why, and what "every position" covers.
 */
const POSITIONS_ONLY = `Only the expert positions are wanted from this text, for someone staffing the assignment: return every position the document says the team must include, key experts and non-key staff alike, under \`expertPositions\`, each with whatever the text states of its code, team list, points, person-months, education, years and languages. The answer has no other list: requirements, evaluation criteria, required documents and the summary are not asked for here. A budget line that names no profession ("other non-key experts", "short-term experts as the need may arise") is not a position: leave it out. If the text names no position, return an empty list.`;

/**
 * For the request that reads the criteria while two others read the rest of
 * the same text. The system prompt's lines between the lists stand (a
 * position's qualifications and the selection's rules are not requirements;
 * a scored criterion can be both a graded requirement and an evaluation
 * criterion), so this only says that a list missing from the answer is no
 * reason to move its rows into the one that is there.
 */
const REQUIREMENTS_ONLY = `Only the qualification criteria are wanted from this text: return every criterion it states under \`requirements\`. The answer has no other list: the expert positions, the evaluation criteria, the documents to submit, the selection's own rules and the summary are read from this same text in separate calls. What counts as a requirement is unchanged: nothing becomes one because its own list is absent here. If the text states no criterion, return an empty list.`;

/** For the request that reads how the selection is run, beside the two that read the criteria and the team. */
const SELECTION_ONLY = `Only how the selection is run is wanted from this text: the evaluation criteria under \`evaluationCriteria\`, the documents a bidder must submit under \`requiredDocuments\`, the selection's own rules under \`tenderRules\`, and the scope summary where this call asks for one. The answer has no other list: the qualification criteria and the expert positions are read from this same text in separate calls. What belongs in each list is unchanged: nothing moves into one because its own list is absent here. Where the text states none of these, return empty lists and null.`;

const ONLY: Readonly<Record<ExtractionAnswer, string | null>> = {
  all: null,
  requirements: REQUIREMENTS_ONLY,
  positions: POSITIONS_ONLY,
  selection: SELECTION_ONLY,
};

function taskFor(input: InstructionInput): string {
  switch (input.kind) {
    case 'notice_body':
      return NOTICE_TASK;
    case 'document':
      return DOCUMENT_TASK;
    case 'document_chunk': {
      const where =
        input.chunk === null
          ? ''
          : `\n\nThis is part ${String(input.chunk.index)} of ${String(input.chunk.total)}.`;
      return `${CHUNK_TASK}${where}`;
    }
  }
}

/**
 * The user turn: instruction, then the source inside a delimiter the system
 * prompt defines as data. A closing tag inside the source itself is defused so
 * document text cannot end the data block early and pose as instructions.
 */
export function buildUserTurn(instruction: string, sourceText: string): string {
  const defused = sourceText.replace(/<\/?source\s*>/giu, (tag) =>
    tag.replace(/source/iu, 'source-text'),
  );
  return `${instruction}\n\n<source>\n${defused}\n</source>`;
}
