import type { NoticeProvenance } from '@pintell/contracts';

/**
 * What a feed `delete` does to a stored row (docs/MIRROR.md, "Deletes"). The
 * foreign keys from product tables to `notices` and `documents` mostly
 * cascade (requirements, declarations, compliance and match scores, analysis
 * requests, summaries, tender rules) or set null (chat conversations, the
 * source document of a verified quote): deleting a row the product still uses
 * would erase an organization's work, or the provenance of a quote, silently.
 * Such a row is kept and the decision is reported; an unreferenced row is
 * deleted, and derived rows (links, chunks, neighbours) go with it.
 */
export type DeleteDecision =
  | { readonly action: 'absent' }
  | { readonly action: 'delete' }
  | { readonly action: 'keep'; readonly reason: string };

/**
 * A notice an operator entered (`provenance = manual`) is Pintell's even when
 * it carries a bank's id; one the product references is kept and marked
 * `upstream_deleted_at`.
 */
export function noticeDeleteDecision(
  stored: { readonly provenance: NoticeProvenance } | null,
  references: readonly string[],
): DeleteDecision {
  if (stored === null) {
    return { action: 'absent' };
  }
  if (stored.provenance === 'manual') {
    return { action: 'keep', reason: 'manual' };
  }
  return references.length > 0
    ? { action: 'keep', reason: `referenced by ${references.join(', ')}` }
    : { action: 'delete' };
}

/** A document an extracted requirement, criterion or run cites keeps its row (and its bytes). */
export function documentDeleteDecision(
  stored: { readonly id: string } | null,
  references: readonly string[],
): DeleteDecision {
  if (stored === null) {
    return { action: 'absent' };
  }
  return references.length > 0
    ? { action: 'keep', reason: `referenced by ${references.join(', ')}` }
    : { action: 'delete' };
}

/** A team lead Pintell paid to enrich (e-mail, summary) is kept for when the person returns. */
export function teamLeadDeleteDecision(
  stored: { readonly enriched: boolean } | null,
): DeleteDecision {
  if (stored === null) {
    return { action: 'absent' };
  }
  return stored.enriched ? { action: 'keep', reason: 'enriched' } : { action: 'delete' };
}
