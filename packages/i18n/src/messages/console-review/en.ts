import { auditEn } from './audit.en.js';
import { categoriesEn } from './categories.en.js';
import { keysEn } from './keys.en.js';
import { queueEn } from './queue.en.js';
import { summariesEn } from './summaries.en.js';

/**
 * Operator console: requirements audit, review queue, requirement keys and category review
 * (module `review`). Split into one part per screen to stay readable.
 */
export const consoleReviewEn = {
  meta: {
    requirements: 'Requirements audit',
    queue: 'Review queue',
    keys: 'Requirement keys',
    categories: 'Category review',
    summaries: 'Summary review',
    summary: 'Scope summary',
  },
  ...auditEn,
  ...queueEn,
  ...keysEn,
  ...categoriesEn,
  ...summariesEn,
} as const;
