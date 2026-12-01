import { complianceEnumsEn } from './compliance.en.js';
import { decisionEnumsEn } from './decision.en.js';
import { opportunityEnumsEn } from './opportunity.en.js';
import { platformEnumsEn } from './platform.en.js';
import { productEnumsEn } from './product.en.js';
import { profileEnumsEn } from './profile.en.js';
import { radarFindingEnumsEn } from './radar-findings.en.js';
import { radarEnumsEn } from './radar.en.js';
import { tenderEnumsEn } from './tenders.en.js';

/**
 * Labels for every enum in @pintell/contracts, grouped by enum
 * (`enums.stage.open`). Split into domain files to stay readable; each part
 * is checked against its contracts types, so a new enum value without a
 * label is a compile error.
 */
export const enumsEn = {
  ...tenderEnumsEn,
  ...complianceEnumsEn,
  ...decisionEnumsEn,
  ...opportunityEnumsEn,
  ...platformEnumsEn,
  ...productEnumsEn,
  ...profileEnumsEn,
  ...radarEnumsEn,
  ...radarFindingEnumsEn,
} as const;
