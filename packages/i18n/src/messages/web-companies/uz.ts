import type { Messages } from '../../canonical.js';
import { companyPagesUz } from './companies.uz.js';
import { teamLeadRosterUz } from './leads.uz.js';
import { recordPagesUz } from './records.uz.js';

export const webCompaniesUz = {
  ...companyPagesUz,
  ...recordPagesUz,
  ...teamLeadRosterUz,
} as const satisfies Messages<'webCompanies'>;
