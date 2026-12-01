import type { Messages } from '../../canonical.js';
import { tenderDetailUz } from './detail.uz.js';
import { tenderFeedUz } from './feed.uz.js';
import { tenderLayoutUz } from './layout.uz.js';
import { tenderListUz } from './list.uz.js';
import { tenderOpportunityUz } from './opportunity.uz.js';
import { tenderPanelsUz } from './panels.uz.js';
import { tenderRadarUz } from './radar.uz.js';

export const webTendersUz = {
  ...tenderListUz,
  ...tenderDetailUz,
  ...tenderPanelsUz,
  ...tenderFeedUz,
  ...tenderLayoutUz,
  ...tenderOpportunityUz,
  ...tenderRadarUz,
} as const satisfies Messages<'webTenders'>;
