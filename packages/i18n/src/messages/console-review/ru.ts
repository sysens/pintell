import type { Messages } from '../../canonical.js';
import { auditRu } from './audit.ru.js';
import { categoriesRu } from './categories.ru.js';
import { keysRu } from './keys.ru.js';
import { queueRu } from './queue.ru.js';
import { summariesRu } from './summaries.ru.js';

export const consoleReviewRu = {
  meta: {
    requirements: 'Аудит требований',
    queue: 'Очередь проверки',
    keys: 'Ключи требований',
    categories: 'Проверка категорий',
    summaries: 'Проверка сводок',
    summary: 'Сводка объёма работ',
  },
  ...auditRu,
  ...queueRu,
  ...keysRu,
  ...categoriesRu,
  ...summariesRu,
} satisfies Messages<'consoleReview'>;
