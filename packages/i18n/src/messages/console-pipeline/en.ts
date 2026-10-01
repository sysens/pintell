import { pipelineComplianceEn } from './compliance.en.js';
import { pipelineExplorerEn } from './explorer.en.js';
import { pipelineNoticesEn } from './notices.en.js';
import { pipelineSearchIndexEn } from './search-index.en.js';
import { pipelineSharedEn } from './shared.en.js';

/**
 * Operator console: compliance extraction (`compliance`), search index (`index`),
 * notices (`notices`), documents (`documents`) and the explorer (`explorer`). Split into
 * screen files to stay readable; each part is checked on its own in uz and ru.
 */
export const consolePipelineEn = {
  meta: {
    compliance: 'Compliance extraction',
    index: 'Search index',
    notices: 'Notices',
    documents: 'Documents',
    explorer: 'Explorer',
  },
  ...pipelineSharedEn,
  ...pipelineComplianceEn,
  ...pipelineSearchIndexEn,
  ...pipelineNoticesEn,
  ...pipelineExplorerEn,
} as const;
