import type { LocaleMessages } from '../../types.js';
import type { layoutContentEn } from './content.en.js';
import { recordsRu } from './records.ru.js';

export const layoutContentRu = {
  content: {
    explorer: {
      scope: 'Охват',
      focus: 'Открытые в фокусном регионе',
    },
    project: {
      documentsTitle: 'Документы',
      documentsDescription:
        'Все документы, на которые ссылаются объявления проекта (каждый хранится один раз), и что из них прочитано.',
      openDocuments: 'Открыть в разделе «Документы»',
      noDocuments: 'Ни одно объявление этого проекта не ссылается на документ.',
    },
    documents: {
      project: 'Номер проекта',
      projectPlaceholder: 'P123456',
      projectInvalid: 'Это не номер проекта.',
      textLayer: 'Текстовый слой',
      textLayerValue: {
        with: 'Есть текстовый слой',
        without: 'Скан без текста',
      },
    },
    notices: {
      noticeType: 'Тип объявления',
      method: 'Метод закупки',
    },
    ...recordsRu,
  },
} satisfies LocaleMessages<typeof layoutContentEn>;
