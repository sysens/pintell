import type { LocaleMessages } from '../../types.js';
import type { teamLeadRosterEn } from './leads.en.js';

export const teamLeadRosterUz = {
  leads: {
    metaTitle: 'Jahon banki loyiha rahbarlari',
    metaDescription:
      'Nusxalangan loyihalarga rahbarlik qiluvchi Jahon banki xodimlari: lavozimi, boʻlinmasi, ish joyi va loyihalarida nechta ochiq tender borligi.',
    title: 'Jahon banki loyiha rahbarlari',
    lead: 'Tenderlar ortidagi loyihalar uchun masʼul bank xodimlari. Maʼlumoti allaqachon tekshirilganlar birinchi koʻrsatiladi.',
    link: 'Jahon banki loyiha rahbarlari',
    searchLabel: 'Loyiha rahbarlarini qidirish',
    searchPlaceholder: 'Ism…',
    apply: 'Qidirish',
    reset: 'Tozalash',
    caption: 'Jahon banki loyiha rahbarlari',
    name: 'Ism',
    role: 'Lavozim va boʻlinma',
    dutyStation: 'Ish joyi',
    projects: 'Loyihalar',
    openNotices: 'Ochiq tenderlar',
    notChecked: 'Hali tekshirilmagan',
    count: '{count, plural, other {# ta loyiha rahbari}}',
    emptyTitle: 'Mos loyiha rahbari topilmadi',
    emptyBody: 'Ismni boshqacha yozib koʻring.',
  },
} as const satisfies LocaleMessages<typeof teamLeadRosterEn>;
