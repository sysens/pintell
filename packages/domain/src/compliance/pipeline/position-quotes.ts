import type { ExpertPositionDraft } from '@pintell/contracts';

import {
  positionRequoter,
  sourceVerifier,
  type PositionRequoter,
  type QuoteVerdict,
} from '../grounding.js';
import type { LayerProposal } from './contract.js';

/** One source's two checks, built on first use: canonicalising a long document is the costly half. */
interface SourceChecks {
  readonly verify: (quote: string) => QuoteVerdict;
  requote: PositionRequoter | null;
}

export interface RequotedPositions {
  readonly proposals: LayerProposal<ExpertPositionDraft>[];
  /** How many of them stand under a shortened quote. */
  readonly requoted: number;
}

/**
 * Position proposals as they go to the ledger: one whose quote its source
 * does not hold, but does hold in the stretch around the position's title,
 * goes under that stretch instead (`positionRequoter`). The rest pass through
 * untouched, the unverifiable among them too — the ledger still grounds every
 * quote itself and withholds what it does not find.
 *
 * `sourceOf` answers with the text a quote of that document is checked
 * against, as the ledger would choose it.
 */
export function requotePositions(
  proposals: readonly LayerProposal<ExpertPositionDraft>[],
  sourceOf: (documentId: string | null) => string,
): RequotedPositions {
  const checks = new Map<string, SourceChecks>();
  let requoted = 0;
  const read = proposals.map((proposal) => {
    const source = sourceOf(proposal.sourceDocumentId);
    let check = checks.get(source);
    if (check === undefined) {
      check = { verify: sourceVerifier(source), requote: null };
      checks.set(source, check);
    }
    const { evidenceQuote, title } = proposal.draft;
    if (check.verify(evidenceQuote) === 'verified') {
      return proposal;
    }
    check.requote ??= positionRequoter(source);
    const held = check.requote(evidenceQuote, title);
    if (held === null) {
      return proposal;
    }
    requoted += 1;
    return { ...proposal, draft: { ...proposal.draft, evidenceQuote: held } };
  });
  return { proposals: read, requoted };
}
