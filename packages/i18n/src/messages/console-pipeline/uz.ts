import type { Messages } from '../../canonical.js';
import { pipelineComplianceUz } from './compliance.uz.js';
import { pipelineExplorerUz } from './explorer.uz.js';
import { pipelineNoticesUz } from './notices.uz.js';
import { pipelineSearchIndexUz } from './search-index.uz.js';
import { pipelineSharedUz } from './shared.uz.js';

export const consolePipelineUz = {
  meta: {
    compliance: 'Talablarni ajratish',
    index: 'Qidiruv indeksi',
    notices: 'Eʼlonlar',
    documents: 'Hujjatlar',
    explorer: 'Tadqiqotchi',
  },
  ...pipelineSharedUz,
  ...pipelineComplianceUz,
  ...pipelineSearchIndexUz,
  ...pipelineNoticesUz,
  ...pipelineExplorerUz,
} satisfies Messages<'consolePipeline'>;
