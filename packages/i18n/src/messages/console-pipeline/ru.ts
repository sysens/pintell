import type { Messages } from '../../canonical.js';
import { pipelineComplianceRu } from './compliance.ru.js';
import { pipelineExplorerRu } from './explorer.ru.js';
import { pipelineNoticesRu } from './notices.ru.js';
import { pipelineSearchIndexRu } from './search-index.ru.js';
import { pipelineSharedRu } from './shared.ru.js';

export const consolePipelineRu = {
  meta: {
    compliance: 'Извлечение требований',
    index: 'Поисковый индекс',
    notices: 'Объявления',
    documents: 'Документы',
    explorer: 'Обозреватель',
  },
  ...pipelineSharedRu,
  ...pipelineComplianceRu,
  ...pipelineSearchIndexRu,
  ...pipelineNoticesRu,
  ...pipelineExplorerRu,
} satisfies Messages<'consolePipeline'>;
