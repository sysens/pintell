import type { LocaleMessages } from '../../types.js';
import type { complianceLayoutEn } from './layout.en.js';

export const complianceLayoutUz = {
  layout: {
    groupCounts: 'bajarilgan: {satisfied} · bajarilmagan: {failed} · ochiq: {unknown}',
    verdictSection: 'Xulosa',
    support: 'Jamoa va namunalar',
    supportLead:
      'Lavozimlar uchun ekspertlar, oʻxshash shartnomalar va qoʻshma korxona hamkorlari.',
  },
} as const satisfies LocaleMessages<typeof complianceLayoutEn>;
