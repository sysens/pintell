import { companyPagesEn } from './companies.en.js';
import { teamLeadRosterEn } from './leads.en.js';
import { recordPagesEn } from './records.en.js';

/** Companies roster, company detail, World Bank team-lead and project pages of apps/web. */
export const webCompaniesEn = {
  ...companyPagesEn,
  ...recordPagesEn,
  ...teamLeadRosterEn,
} as const;
