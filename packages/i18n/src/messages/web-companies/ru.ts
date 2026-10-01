import type { Messages } from '../../canonical.js';
import { companyPagesRu } from './companies.ru.js';
import { teamLeadRosterRu } from './leads.ru.js';
import { recordPagesRu } from './records.ru.js';

export const webCompaniesRu = {
  ...companyPagesRu,
  ...recordPagesRu,
  ...teamLeadRosterRu,
} as const satisfies Messages<'webCompanies'>;
