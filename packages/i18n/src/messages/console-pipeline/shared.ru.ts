import type { LocaleMessages } from '../../types.js';
import type { pipelineSharedEn } from './shared.en.js';

export const pipelineSharedRu = {
  shared: {
    newTab: '(откроется в новой вкладке)',
    open: 'Открыть',
    opening: 'Открываем…',
    selected: 'Выбрано: {count}',
    clearSelection: 'Снять выбор',
    notFound: 'Возможно, запись удалена или адрес введён с ошибкой.',
    size: {
      bytes: '{value} Б',
      kb: '{value} КБ',
      mb: '{value} МБ',
      gb: '{value} ГБ',
    },
    document: {
      file: 'Документ',
      kind: 'Вид',
      state: 'Состояние',
      origin: 'Происхождение',
      content: 'Содержимое',
      fetch: 'Загрузка',
      notices: 'Объявления',
      requirements: 'Требования',
      actions: 'Действия',
      owner: 'Организация {id}',
      pages:
        '{count, plural, one {# страница} few {# страницы} many {# страниц} other {# страницы}}',
      chars: '{count, plural, one {# символ} few {# символа} many {# символов} other {# символа}}',
      textLayer: 'Есть текстовый слой',
      noTextLayer: 'Нет текстового слоя',
      parser: 'Парсер: {parser}',
      notRead: 'Ещё не прочитан',
      attempts:
        '{count, plural, one {# попытка} few {# попытки} many {# попыток} other {# попытки}}',
      http: 'HTTP {status}',
      notFetched: 'Ещё не загружен',
      fetchedAt: 'Загружен {date}',
      lastError: 'Ошибка загрузки',
      parseError: 'Ошибка разбора',
      noNotices: 'Ни одно объявление на него не ссылается',
      requirementsLink: 'требования, прочитанные из этого документа',
      upstream: 'Источник',
    },
  },
} satisfies LocaleMessages<typeof pipelineSharedEn>;
