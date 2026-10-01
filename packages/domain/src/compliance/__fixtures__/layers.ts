import type { RequirementDraft } from '@pintell/contracts';

import { layerResult, type LayerProposal, type LayerResult } from '../pipeline/contract.js';
import type { LayerCall, LayerRunner } from '../pipeline/run.js';

/**
 * Two clauses of a real Invitation for Bids, as the notice body column holds
 * them. L1 reads a turnover figure and a bid security out of this and nothing else.
 */
export const NOTICE_BODY =
  '<p>Minimum average annual turnover of USD 28,000,000.00 (twenty-eight ' +
  'million United States Dollars), calculated as total certified payments ' +
  'received for contracts in progress and/or completed within past three ' +
  'years (2023-2025), divided by three.</p>' +
  '<p>All Bids must be accompanied by a Bid Security of USD 280,000.00 (Two ' +
  'hundred and eighty thousand United States Dollars).</p>';

export interface ScriptedLayer {
  readonly run: LayerRunner;
  readonly calls: LayerCall[];
}

/** A layer that answers from a script, in order, and records what it was asked. */
export function scripted(...results: (LayerResult | Error)[]): ScriptedLayer {
  const calls: LayerCall[] = [];
  const queue = [...results];
  return {
    calls,
    run: (call) => {
      calls.push(call);
      const next = queue.shift() ?? layerResult();
      return next instanceof Error ? Promise.reject(next) : Promise.resolve(next);
    },
  };
}

export function proposals(...drafts: RequirementDraft[]): LayerProposal<RequirementDraft>[] {
  return drafts.map((draft) => ({ draft, sourceDocumentId: null }));
}
