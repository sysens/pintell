import type { Messages } from '../../canonical.js';
import { tenderDetailRu } from './detail.ru.js';
import { tenderFeedRu } from './feed.ru.js';
import { tenderLayoutRu } from './layout.ru.js';
import { tenderListRu } from './list.ru.js';
import { tenderOpportunityRu } from './opportunity.ru.js';
import { tenderPanelsRu } from './panels.ru.js';
import { tenderRadarRu } from './radar.ru.js';

export const webTendersRu = {
  ...tenderListRu,
  ...tenderDetailRu,
  ...tenderPanelsRu,
  ...tenderFeedRu,
  ...tenderLayoutRu,
  ...tenderOpportunityRu,
  ...tenderRadarRu,
} as const satisfies Messages<'webTenders'>;
