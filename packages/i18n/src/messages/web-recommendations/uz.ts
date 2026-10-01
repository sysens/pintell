import type { Messages } from '../../canonical.js';

export const webRecommendationsUz = {
  title: 'Tavsiya etilgan tenderlar',
  lead: 'Kompaniya profilingizga qanchalik mos kelishi boʻyicha saralangan ochiq tenderlar va har bir bahoning sabablari.',
  improve: 'Yaxshiroq moslik uchun profilingizni toʻldiring',
  floorLabel: 'Eng past moslik',
  floorAny: 'Istalgan',
  floor: '{score}+',
  emptyTitle: 'Hali tavsiyalar yoʻq',
  emptyBody:
    'Kompaniya profiliga sohalar, mamlakatlar va tajribangizni qoʻshing yoki eng past moslik chegarasini pasaytiring.',
  scoreLabel: 'Moslik darajasi: 100 dan {score}',
  gate: {
    pass: 'Majburiy talablar bajarilgan',
    fail: 'Majburiy talab bajarilmagan',
    unknown: 'Majburiy talablar aniqlanmagan',
  },
  reasons: 'Asosiy sabablar',
  reasonsLoading: 'Sabablar yuklanmoqda…',
  reasonsFailed: 'Sabablarni yuklab boʻlmadi.',
  check: 'Muvofiqlikni tekshirish',
  scoreTitle: 'Moslik',
  count: '{count, plural, other {# ta tavsiya etilgan tender}}',
} as const satisfies Messages<'webRecommendations'>;
