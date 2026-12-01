import type { Messages } from '../../canonical.js';
import { complianceEnumsRu } from './compliance.ru.js';
import { decisionEnumsRu } from './decision.ru.js';
import { opportunityEnumsRu } from './opportunity.ru.js';
import { platformEnumsRu } from './platform.ru.js';
import { productEnumsRu } from './product.ru.js';
import { profileEnumsRu } from './profile.ru.js';
import { radarFindingEnumsRu } from './radar-findings.ru.js';
import { radarEnumsRu } from './radar.ru.js';
import { tenderEnumsRu } from './tenders.ru.js';

export const enumsRu = {
  ...tenderEnumsRu,
  ...complianceEnumsRu,
  ...decisionEnumsRu,
  ...opportunityEnumsRu,
  ...platformEnumsRu,
  ...productEnumsRu,
  ...profileEnumsRu,
  ...radarEnumsRu,
  ...radarFindingEnumsRu,
} satisfies Messages<'enums'>;
