import type { Messages } from '../../canonical.js';
import { pipelineAiUsageRu } from './ai-usage.ru.js';
import { pipelineComplianceRu } from './compliance.ru.js';
import { pipelineExplorerRu } from './explorer.ru.js';
import { pipelineNoticesRu } from './notices.ru.js';
import { pipelineRadarRu } from './radar.ru.js';
import { pipelineSearchIndexRu } from './search-index.ru.js';
import { pipelineSharedRu } from './shared.ru.js';

export const consolePipelineRu = {
  meta: {
    aiUsage: 'Расход ИИ',
    radar: 'Радар рисков',
    compliance: 'Извлечение требований',
    index: 'Поисковый индекс',
    notices: 'Объявления',
    documents: 'Документы',
    explorer: 'Обозреватель',
  },
  ...pipelineSharedRu,
  ...pipelineComplianceRu,
  ...pipelineAiUsageRu,
  ...pipelineRadarRu,
  ...pipelineSearchIndexRu,
  ...pipelineNoticesRu,
  ...pipelineExplorerRu,
} satisfies Messages<'consolePipeline'>;
