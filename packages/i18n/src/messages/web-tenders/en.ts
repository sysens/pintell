import { tenderDetailEn } from './detail.en.js';
import { tenderFeedEn } from './feed.en.js';
import { tenderLayoutEn } from './layout.en.js';
import { tenderListEn } from './list.en.js';
import { tenderOpportunityEn } from './opportunity.en.js';
import { tenderPanelsEn } from './panels.en.js';
import { tenderRadarEn } from './radar.en.js';

/** Tender list and tender detail pages of apps/web, split into parts to stay readable. */
export const webTendersEn = {
  ...tenderListEn,
  ...tenderDetailEn,
  ...tenderPanelsEn,
  ...tenderFeedEn,
  ...tenderLayoutEn,
  ...tenderOpportunityEn,
  ...tenderRadarEn,
} as const;
