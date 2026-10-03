import type { Messages } from '../../canonical.js';
import { pipelineAiUsageUz } from './ai-usage.uz.js';
import { pipelineComplianceUz } from './compliance.uz.js';
import { pipelineExplorerUz } from './explorer.uz.js';
import { pipelineNoticesUz } from './notices.uz.js';
import { pipelineSearchIndexUz } from './search-index.uz.js';
import { pipelineSharedUz } from './shared.uz.js';

export const consolePipelineUz = {
  meta: {
    aiUsage: 'AI sarfi',
    compliance: 'Talablarni ajratish',
    index: 'Qidiruv indeksi',
    notices: 'Eʼlonlar',
    documents: 'Hujjatlar',
    explorer: 'Tadqiqotchi',
  },
  ...pipelineSharedUz,
  ...pipelineComplianceUz,
  ...pipelineAiUsageUz,
  ...pipelineSearchIndexUz,
  ...pipelineNoticesUz,
  ...pipelineExplorerUz,
} satisfies Messages<'consolePipeline'>;
