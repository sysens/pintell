import type { LocaleMessages } from '../../types.js';
import type { tenderDetailEn } from './detail.en.js';

export const tenderDetailUz = {
  detail: {
    metaDescription: '{noticeType}, moliyalashtiruvchi: {bank}, {country}. Muddat: {deadline}.',
    metaNoDeadline: 'muddat eʼlon qilinmagan',
    breadcrumbHome: 'Bosh sahifa',
    breadcrumbTenders: 'Tenderlar',
    share: 'Ulashish',
    copied: 'Havola nusxalandi',
    copyFailed: 'Havolani nusxalab boʻlmadi. Uni manzil satridan nusxalang.',
    print: 'Chop etish',
    openSource: '{host} saytida ochish',
    posted: 'Eʼlon qilingan: {date}',
    updated: 'Yangilangan: {date}',
    mirrored: 'Sinxronlangan: {time}',
    manualHint:
      'Pintell mutaxassislari qoʻlda kiritgan: ular bank manbalarimizga hali tushmagan tenderlarni qoʻshib boradi.',
  },
  deadline: {
    title: 'Hujjat topshirish muddati',
    localTime: '{date}, {time}',
    dateOnly: '{date}',
    zone: 'Vaqt mintaqasi: {zone}',
    precision: 'Aniqligi: {precision}',
    viewerClock: 'Teskari sanoq qurilmangiz soati boʻyicha yuradi.',
  },
  preview: {
    title: 'Toʻliq eʼlonni oʻqish uchun kiring',
    lead: 'Tenderlarni hamma koʻra oladi. Tasdiqlangan tashkilot aʼzolari qoʻshimcha ravishda quyidagilarni koʻradi:',
    body: 'Eʼlonning toʻliq matni',
    structured: 'Topshirish shartlari, baholash mezonlari, asosiy ekspertlar va smeta',
    contacts: 'Barcha kontaktlar va ularning ishonchliligi',
    tor: 'Texnik topshiriqni (ToR) qanday olish mumkinligi',
    project: 'Asosiy loyiha va uning hujjatlari',
    award: 'Barcha ishtirokchilar koʻrsatilgan shartnoma natijalari',
    compliance: 'Kompaniya profilingiz boʻyicha muvofiqlik tekshiruvi',
    signIn: 'Kirish',
    register: 'Tashkilotni roʻyxatdan oʻtkazish',
    pendingTitle: 'Tashkilotingiz tasdiqlangach, toʻliq maʼlumot ochiladi',
    pendingBody:
      'Har bir yangi tashkilotni operator koʻrib chiqadi. Tashkilotingiz tasdiqlanishi bilan toʻliq eʼlonni koʻrasiz.',
    pendingLink: 'Holatini koʻrish',
  },
  body: {
    empty: 'Eʼlon matnsiz eʼlon qilingan.',
  },
} as const satisfies LocaleMessages<typeof tenderDetailEn>;
