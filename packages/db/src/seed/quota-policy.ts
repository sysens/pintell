import type { quotaPolicy } from '../schema/accounts.js';

export type QuotaPolicyRow = typeof quotaPolicy.$inferInsert;

/**
 * The first quota policy row. 500,000 tokens a month is the legacy default
 * (CHAT_MONTHLY_TOKEN_LIMIT); after this seed the console owns the row.
 */
export const INITIAL_QUOTA_POLICY: QuotaPolicyRow = {
  id: 1,
  defaultMonthlyTokens: 500_000,
  planLimits: {
    trial: 200_000,
    standard: 500_000,
    enterprise: 3_000_000,
  },
};
