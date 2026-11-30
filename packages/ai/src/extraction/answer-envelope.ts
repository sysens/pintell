import { z } from 'zod';

import type { AiFailure } from '../core/failure.js';
import { answerCarries, type ExtractionAnswer } from './output-schema.js';

type Json = z.infer<ReturnType<typeof z.json>>;

/** The lists an answer carries rows in. */
export const ANSWER_LISTS = [
  'requirements',
  'expertPositions',
  'evaluationCriteria',
  'requiredDocuments',
] as const;
export type AnswerList = (typeof ANSWER_LISTS)[number];

/**
 * A part an answer was asked for and did not give in the asked shape: a list
 * left out or written as something else (`"evaluationCriteria": "None"`), or
 * no confidence. A model gateway carries the schema as an instruction only,
 * so its answers can do this; Anthropic's API enforces the schema and never
 * does.
 */
export interface LostPart {
  readonly part: AnswerList | 'extractionConfidence';
  /** What stood there instead: `missing`, `a string`, `null`, … */
  readonly received: string;
}

/**
 * The answer's outer shape. Rows stay raw JSON here so one bad row cannot sink
 * the rest, and a lost list reads as empty so it cannot sink the other lists.
 */
export interface ExtractionEnvelope {
  requirements: Json[];
  expertPositions: Json[];
  evaluationCriteria: Json[];
  requiredDocuments: Json[];
  scopeSummary?: Json | undefined;
  tenderRules?: Json | undefined;
  /** 0 when the answer gave none: an unrated answer is held for review like an unsure one. */
  extractionConfidence: number;
  lost: LostPart[];
}

function shapeOf(value: Json | undefined): string {
  if (value === undefined) {
    return 'missing';
  }
  if (value === null) {
    return 'null';
  }
  if (Array.isArray(value)) {
    return 'a list';
  }
  return typeof value === 'object' ? 'an object' : `a ${typeof value}`;
}

function envelopeFrom(raw: Readonly<Record<string, Json>>, answer: ExtractionAnswer) {
  const lost: LostPart[] = [];
  const list = (part: AnswerList): Json[] => {
    if (!answerCarries(answer, part)) {
      return [];
    }
    const value = raw[part];
    if (Array.isArray(value)) {
      return value;
    }
    lost.push({ part, received: shapeOf(value) });
    return [];
  };
  const optional = (part: 'scopeSummary' | 'tenderRules') =>
    answerCarries(answer, part) ? raw[part] : undefined;
  const lists = {
    requirements: list('requirements'),
    expertPositions: list('expertPositions'),
    evaluationCriteria: list('evaluationCriteria'),
    requiredDocuments: list('requiredDocuments'),
  };
  // Named after the lists, in the order the schema asks for them.
  const confidence = raw.extractionConfidence;
  if (typeof confidence !== 'number') {
    lost.push({ part: 'extractionConfidence', received: shapeOf(confidence) });
  }
  const envelope: ExtractionEnvelope = {
    ...lists,
    scopeSummary: optional('scopeSummary'),
    tenderRules: optional('tenderRules'),
    extractionConfidence: typeof confidence === 'number' ? confidence : 0,
    lost,
  };
  return envelope;
}

/**
 * The outer shape of one answer, read into the full envelope with the lists
 * it was not asked for left empty: what another answer would carry is not
 * read from it. An answer must be a JSON object holding at least one of its
 * own lists; one that holds none read nothing and fails as `invalid_output`.
 * Beyond that a list it lost is read as empty and named in `lost`, so the
 * lists it did return are kept and the reading can say what it did not read.
 */
export function answerEnvelopeSchema(answer: ExtractionAnswer): z.ZodType<ExtractionEnvelope> {
  const lists = ANSWER_LISTS.filter((part) => answerCarries(answer, part));
  return z
    .record(z.string(), z.json())
    .superRefine((raw, context) => {
      if (lists.some((part) => Array.isArray(raw[part]))) {
        return;
      }
      for (const part of lists) {
        context.addIssue({
          code: 'custom',
          path: [part],
          message: `expected a list, received ${shapeOf(raw[part])}`,
        });
      }
    })
    .transform((raw) => envelopeFrom(raw, answer));
}

/** The whole answer's shape, as a gateway reads it in one request. */
export const extractionEnvelopeSchema = answerEnvelopeSchema('all');

/**
 * The failure a reading reports for the lists its answers lost: the rows they
 * did return are kept, and the layer is marked degraded so the source is read
 * again rather than stored as having none. A lost confidence alone loses no
 * rows and is no failure.
 */
export function lostListsFailure(lost: readonly LostPart[]): AiFailure | null {
  const lists = lost.filter((item) => item.part !== 'extractionConfidence');
  if (lists.length === 0) {
    return null;
  }
  const named = lists.map((item) => `${item.part} (${item.received})`).join(', ');
  return {
    reason: 'invalid_output',
    message: `The answer gave no list for ${named}; the lists it gave are kept.`,
  };
}
