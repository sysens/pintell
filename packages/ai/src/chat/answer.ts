import { z } from 'zod';

import { type StructuredSchema, toStructuredSchema } from '../core/structured-schema.js';

/**
 * The answer's shape, enforced by the API rather than requested in prose.
 * `sources` needs at least one index, so a claim without a citation is not
 * something the model can return at all; an index is a position in the list of
 * sources this request showed, so the model cannot cite a document it was not
 * given, invent a notice id, or produce a URL.
 */
export const answerWireSchema = z.object({
  claims: z.array(
    z.object({
      text: z.string().describe('One self-contained sentence in the language of the question'),
      sources: z
        .array(z.number().int())
        .min(1)
        .describe('Numbers of the sources that support this sentence'),
    }),
  ),
});

export const ANSWER_FORMAT: StructuredSchema = toStructuredSchema(answerWireSchema);

/** What arrives from the model, before its citations are checked. */
export const rawClaimSchema = z.object({ text: z.string(), sources: z.array(z.number()) });
export type RawClaim = z.infer<typeof rawClaimSchema>;
export const rawAnswerSchema = z.object({ claims: z.array(rawClaimSchema) });

/** A claim that survived the citation check. */
export interface ChatClaim {
  text: string;
  /** Sorted, unique, every one a valid index into the request's sources. */
  sources: number[];
}

export type ClaimCheck =
  { kind: 'kept'; claim: ChatClaim } | { kind: 'unsupported' } | { kind: 'empty' };

/**
 * Keeps the citations that point at sources which exist. An out-of-range index
 * is dropped, never clamped: clamped to the nearest passage it would point at
 * a sentence that does not support the claim, which is worse than no citation
 * because it looks like one. A claim left with nothing is unsupported.
 */
export function checkClaim(claim: RawClaim, sourceCount: number): ClaimCheck {
  const text = claim.text.trim();
  if (text === '') {
    return { kind: 'empty' };
  }
  const sources = [
    ...new Set(
      claim.sources.filter((index) => Number.isInteger(index) && index >= 0 && index < sourceCount),
    ),
  ].sort((a, b) => a - b);
  return sources.length === 0
    ? { kind: 'unsupported' }
    : { kind: 'kept', claim: { text, sources } };
}

export interface ValidatedAnswer {
  claims: ChatClaim[];
  /** Claims removed because nothing they cited exists — reported, never hidden. */
  unsupported: number;
}

export function validateAnswer(claims: readonly RawClaim[], sourceCount: number): ValidatedAnswer {
  const kept: ChatClaim[] = [];
  let unsupported = 0;
  for (const claim of claims) {
    const checked = checkClaim(claim, sourceCount);
    if (checked.kind === 'kept') {
      kept.push(checked.claim);
    } else if (checked.kind === 'unsupported') {
      unsupported += 1;
    }
  }
  return { claims: kept, unsupported };
}
