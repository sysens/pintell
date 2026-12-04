import type { Messages } from '../../canonical.js';
import { tenderDetailRu } from './detail.ru.js';
import { tenderFeedRu } from './feed.ru.js';
import { tenderLayoutRu } from './layout.ru.js';
import { tenderListRu } from './list.ru.js';
import { tenderOpportunityRu } from './opportunity.ru.js';
import { tenderPanelsRu } from './panels.ru.js';
import { tenderRadarClearRu } from './radar-clear.ru.js';
import { tenderRadarGuideRu } from './radar-guide.ru.js';
import { tenderRadarLevelsRu } from './radar-levels.ru.js';
import { tenderRadarReportRu } from './radar-report.ru.js';
import { tenderRadarRu } from './radar.ru.js';

export const webTendersRu = {
  ...tenderListRu,
  ...tenderDetailRu,
  ...tenderPanelsRu,
  ...tenderFeedRu,
  ...tenderLayoutRu,
  ...tenderOpportunityRu,
  ...tenderRadarRu,
  ...tenderRadarGuideRu,
  ...tenderRadarLevelsRu,
  ...tenderRadarClearRu,
  ...tenderRadarReportRu,
} as const satisfies Messages<'webTenders'>;
