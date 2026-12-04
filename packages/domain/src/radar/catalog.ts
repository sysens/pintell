import type { RadarBasis, RadarCode, RadarRule, RadarScope } from '@pintell/contracts';

import {
  REGULATION_RULES,
  REGULATIONS_EDITION,
  REGULATIONS_TITLE,
  REGULATIONS_URL,
  type RegulationRule,
} from './regulations.js';

/** Kept in the contracts: the database's list queries read it too (docs/RADAR.md). */
export { RADAR_RULES_VERSION } from '@pintell/contracts';

export interface RadarCatalogEntry {
  readonly scope: RadarScope;
  readonly basis: RadarBasis;
  /** The bank rule a signal is measured against; null when it compares facts or peers. */
  readonly rule: RegulationRule | null;
}

const entry = (
  scope: RadarScope,
  basis: RadarBasis,
  rule: RegulationRule | null = null,
): RadarCatalogEntry => ({
  scope,
  basis,
  rule,
});

export const RADAR_CATALOG: Readonly<Record<RadarCode, RadarCatalogEntry>> = {
  submission_period: entry('notice', 'rule', REGULATION_RULES.eoiPeriod),
  deadline_text: entry('notice', 'fact'),
  reference_text: entry('notice', 'fact'),
  contact_email_text: entry('notice', 'fact'),
  webmail_contact: entry('notice', 'fact'),
  amendment: entry('notice', 'fact'),
  retender: entry('notice', 'rule', REGULATION_RULES.rejectAll),
  restrictive_criteria: entry('notice', 'rule', REGULATION_RULES.shortlisting),
  regulations_edition: entry('notice', 'fact'),
  single_bid: entry('award', 'rule', REGULATION_RULES.singleBid),
  lowest_bid_not_awarded: entry('award', 'rule', REGULATION_RULES.mostAdvantageous),
  price_above_evaluated: entry('award', 'fact'),
  price_above_estimate: entry('award', 'rule', REGULATION_RULES.overEstimate),
  mass_rejection: entry('award', 'fact'),
  sanctioned_participant: entry('award', 'rule', REGULATION_RULES.sanctions),
  direct_selection: entry('award', 'rule', REGULATION_RULES.directSelection),
  supplier_concentration: entry('buyer', 'peer'),
  direct_selection_share: entry('buyer', 'peer'),
  single_bid_share: entry('buyer', 'peer'),
  short_submission_share: entry('buyer', 'rule', REGULATION_RULES.eoiPeriod),
  mass_rejection_share: entry('buyer', 'peer'),
  retender_frequency: entry('buyer', 'fact'),
  sanctioned_participants: entry('buyer', 'rule', REGULATION_RULES.sanctions),
  award_anomalies: entry('buyer', 'fact'),
  isr_rating: entry('project', 'fact'),
  disbursement_lag: entry('project', 'fact'),
  closing_extension: entry('project', 'fact'),
  cancellation: entry('project', 'fact'),
  idle_financing: entry('project', 'fact'),
  team_lead_change: entry('project', 'fact'),
  inspection_panel: entry('project', 'fact'),
};

/**
 * The Bank rule beside a result, as the API serves it; undefined for a check
 * that compares facts or peers. Read at serve time, so stored results need
 * no recompute when a quote is corrected.
 */
export function radarRule(code: RadarCode): RadarRule | undefined {
  const rule = RADAR_CATALOG[code].rule;
  return rule === null
    ? undefined
    : {
        paragraph: rule.paragraph,
        quote: rule.quote,
        highlights: [...rule.highlights],
        title: REGULATIONS_TITLE,
        url: REGULATIONS_URL,
        edition: REGULATIONS_EDITION,
      };
}
