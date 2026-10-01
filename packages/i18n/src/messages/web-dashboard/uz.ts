import type { Messages } from '../../canonical.js';

export const webDashboardUz = {
  meta: {
    title: 'Kabinet',
    description:
      'Hisobingiz bir qarashda: holati, profilingiz, tavsiya etilgan tenderlar, saqlangan qidiruvlar va bildirishnomalar.',
  },
  eyebrow: 'Shaxsiy kabinet',
  company: {
    lead: 'Tashkilotingiz bir qarashda: tekshiruv holati, profili qanchalik toʻldirilgani va eʼtiboringizni talab qiladigan narsalar.',
    profileTitle: 'Kompaniya profili',
    profileAction: 'Kompaniya profilini ochish',
    membersTitle: 'Aʼzolar',
    members: '{count, plural, other {# ta aʼzo}}',
    membersUnavailable: 'Aʼzolar sonini hozir koʻrsatib boʻlmaydi.',
    membersAction: 'Aʼzolarni boshqarish',
    recommendationsTitle: 'Tavsiya etilgan tenderlar',
    recommendationsEmpty:
      'Hozircha profilga mos ochiq tender yoʻq. Profil toʻliqroq boʻlsa, koʻproq mos tender topiladi.',
  },
  expert: {
    lead: 'Ekspert hisobingiz bir qarashda: tekshiruv holati, profilingiz qanchalik toʻldirilgani va yakka konsultantlar uchun topshiriqlar.',
    profileTitle: 'Ekspert profili',
    profileAction: 'Ekspert profilini ochish',
    recommendationsTitle: 'Yakka konsultantlar uchun topshiriqlar',
    recommendationsEmpty:
      'Hozircha profilingizga mos, yakka konsultantlar uchun ochiq topshiriq yoʻq. Profil toʻliqroq boʻlsa, koʻproq mos topshiriq topiladi.',
  },
  account: {
    title: 'Hisob',
    type: 'Hisob turi',
    status: 'Holati',
    plan: 'Tarif',
    role: 'Sizning rolingiz',
    since: 'Roʻyxatdan oʻtgan',
  },
  completeness: {
    label: 'Profil toʻliqligi',
    percent: '{percent}% toʻldirilgan',
    sections: '{total} ta boʻlimdan {done} tasi toʻldirilgan',
    notSaved:
      'Hali hech narsa koʻrsatilmagan, shuning uchun muvofiqlik tekshiruvlari talablarga javob berishingizni aniqlay olmaydi.',
    saved: 'Oxirgi saqlangan: {date}',
    unavailable: 'Profilni hozir yuklab boʻlmadi.',
  },
  recommendations: {
    viewAll: 'Barcha tavsiyalar',
    score: 'Moslik: 100 dan {score}',
    deadline: 'Muddat: {date}',
    unavailable: 'Tavsiyalarni hozir yuklab boʻlmadi.',
  },
  savedSearches: {
    title: 'Saqlangan qidiruvlar',
    count: '{count, plural, =0 {Hali saqlangan qidiruv yoʻq} other {# ta saqlangan qidiruv}}',
    newMatches: '{count, plural, other {# ta yangi moslik}}',
    empty: 'Yangi mos tenderlar paydo boʻlishi bilan xabar olish uchun tender qidiruvini saqlang.',
    viewAll: 'Saqlangan qidiruvlarni boshqarish',
    unavailable: 'Saqlangan qidiruvlarni hozir yuklab boʻlmadi.',
  },
  notifications: {
    title: 'Bildirishnomalar',
    unread: '{count, plural, =0 {Oʻqilmagan yoʻq} other {# ta oʻqilmagan}}',
    viewAll: 'Barcha bildirishnomalar',
    unavailable: 'Bildirishnomalarni hozir yuklab boʻlmadi.',
  },
} as const satisfies Messages<'webDashboard'>;
