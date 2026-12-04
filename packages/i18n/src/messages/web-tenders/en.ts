import { tenderDetailEn } from './detail.en.js';
import { tenderFeedEn } from './feed.en.js';
import { tenderLayoutEn } from './layout.en.js';
import { tenderListEn } from './list.en.js';
import { tenderOpportunityEn } from './opportunity.en.js';
import { tenderPanelsEn } from './panels.en.js';
import { tenderRadarClearEn } from './radar-clear.en.js';
import { tenderRadarGuideEn } from './radar-guide.en.js';
import { tenderRadarLevelsEn } from './radar-levels.en.js';
import { tenderRadarReportEn } from './radar-report.en.js';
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
  ...tenderRadarGuideEn,
  ...tenderRadarLevelsEn,
  ...tenderRadarClearEn,
  ...tenderRadarReportEn,
} as const;
