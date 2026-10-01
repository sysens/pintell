import type { Messages } from '../../canonical.js';
import { complianceEnumsRu } from './compliance.ru.js';
import { opportunityEnumsRu } from './opportunity.ru.js';
import { platformEnumsRu } from './platform.ru.js';
import { productEnumsRu } from './product.ru.js';
import { tenderEnumsRu } from './tenders.ru.js';

export const enumsRu = {
  ...tenderEnumsRu,
  ...complianceEnumsRu,
  ...opportunityEnumsRu,
  ...platformEnumsRu,
  ...productEnumsRu,
} satisfies Messages<'enums'>;
