import type { Messages } from '../../canonical.js';
import { tenderDetailUz } from './detail.uz.js';
import { tenderFeedUz } from './feed.uz.js';
import { tenderLayoutUz } from './layout.uz.js';
import { tenderListUz } from './list.uz.js';
import { tenderOpportunityUz } from './opportunity.uz.js';
import { tenderPanelsUz } from './panels.uz.js';
import { tenderRadarClearUz } from './radar-clear.uz.js';
import { tenderRadarGuideUz } from './radar-guide.uz.js';
import { tenderRadarLevelsUz } from './radar-levels.uz.js';
import { tenderRadarReportUz } from './radar-report.uz.js';
import { tenderRadarUz } from './radar.uz.js';

export const webTendersUz = {
  ...tenderListUz,
  ...tenderDetailUz,
  ...tenderPanelsUz,
  ...tenderFeedUz,
  ...tenderLayoutUz,
  ...tenderOpportunityUz,
  ...tenderRadarUz,
  ...tenderRadarGuideUz,
  ...tenderRadarLevelsUz,
  ...tenderRadarClearUz,
  ...tenderRadarReportUz,
} as const satisfies Messages<'webTenders'>;
