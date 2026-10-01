import type { EnrichStep } from '@pintell/contracts';

import type { JobNameOf } from './types.js';

/**
 * The job behind each enrichment step an operator can trigger by hand
 * (`ENRICH_STEPS` in @pintell/contracts, console L-45). All run on `enrich`.
 */
export const ENRICH_STEP_JOBS = {
  classify: 'classify',
  parse_awards: 'parse-awards',
  sync_projects: 'sync-projects',
  enrich_websites: 'enrich-websites',
  enrich_team_leads: 'enrich-team-leads',
} as const satisfies Readonly<Record<EnrichStep, JobNameOf<'enrich'>>>;
