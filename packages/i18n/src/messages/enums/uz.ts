import type { Messages } from '../../canonical.js';
import { complianceEnumsUz } from './compliance.uz.js';
import { decisionEnumsUz } from './decision.uz.js';
import { opportunityEnumsUz } from './opportunity.uz.js';
import { platformEnumsUz } from './platform.uz.js';
import { productEnumsUz } from './product.uz.js';
import { profileEnumsUz } from './profile.uz.js';
import { tenderEnumsUz } from './tenders.uz.js';

export const enumsUz = {
  ...tenderEnumsUz,
  ...complianceEnumsUz,
  ...decisionEnumsUz,
  ...opportunityEnumsUz,
  ...platformEnumsUz,
  ...productEnumsUz,
  ...profileEnumsUz,
} satisfies Messages<'enums'>;
