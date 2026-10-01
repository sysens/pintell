import type { Transport } from '../../transport.js';
import { consoleContentApi } from './content.js';
import { consoleExpertsApi } from './experts.js';
import { consoleGovernanceApi } from './governance.js';
import { consoleNoticeEntryApi } from './notice-entry.js';
import { consoleOperationsApi } from './operations.js';
import { consoleSummariesApi } from './summaries.js';

export * from './content.js';
export * from './experts.js';
export * from './governance.js';
export * from './notice-entry.js';
export * from './operations.js';
export * from './summaries.js';

/** Every `/v1/console/*` endpoint, flattened into one namespace. */
export function consoleApi(t: Transport) {
  const experts = consoleExpertsApi(t);
  const content = consoleContentApi(t);
  return {
    ...consoleOperationsApi(t),
    ...consoleGovernanceApi(t),
    ...content,
    notices: { ...content.notices, ...consoleNoticeEntryApi(t) },
    ...consoleSummariesApi(t),
    experts: experts.experts,
    expertCategories: experts.categories,
    terms: experts.terms,
  };
}

export type ConsoleApi = ReturnType<typeof consoleApi>;
