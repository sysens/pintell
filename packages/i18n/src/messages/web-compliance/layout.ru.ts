import type { LocaleMessages } from '../../types.js';
import type { complianceLayoutEn } from './layout.en.js';

export const complianceLayoutRu = {
  layout: {
    groupCounts: 'выполнено: {satisfied} · не выполнено: {failed} · открыто: {unknown}',
    verdictSection: 'Итог',
    support: 'Команда и примеры',
    supportLead: 'Эксперты на позиции, похожие контракты и возможные партнёры по консорциуму.',
  },
} as const satisfies LocaleMessages<typeof complianceLayoutEn>;
