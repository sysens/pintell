import type { LocaleMessages } from '../../types.js';
import type { layoutContentEn } from './content.en.js';
import { recordsUz } from './records.uz.js';

export const layoutContentUz = {
  content: {
    explorer: {
      scope: 'Qamrov',
      focus: 'Fokus mintaqada ochiq',
    },
    project: {
      documentsTitle: 'Hujjatlar',
      documentsDescription:
        'Shu loyiha eʼlonlari havola qilgan har bir hujjat (har biri bir marta saqlanadi) va undan oʻqilganlar.',
      openDocuments: 'Hujjatlar boʻlimida ochish',
      noDocuments: 'Bu loyihaning birorta eʼloni hujjatga havola qilmaydi.',
    },
    documents: {
      project: 'Loyiha raqami',
      projectPlaceholder: 'P123456',
      projectInvalid: 'Bu loyiha raqami emas.',
      textLayer: 'Matn qatlami',
      textLayerValue: {
        with: 'Matn qatlami bor',
        without: 'Matnsiz skaner',
      },
    },
    notices: {
      noticeType: 'Eʼlon turi',
      method: 'Xarid usuli',
    },
    ...recordsUz,
  },
} satisfies LocaleMessages<typeof layoutContentEn>;
