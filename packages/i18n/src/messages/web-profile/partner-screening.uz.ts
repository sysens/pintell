import type { LocaleMessages } from '../../types.js';
import type { partnerScreeningProfileEn } from './partner-screening.en.js';

export const partnerScreeningProfileUz = {
  partnerScreening: {
    title: 'Hamkorlar va raqobatchilar qora roʻyxatlarda',
    lead: 'Istalgan firma — QK hamkori, subpudratchi yoki raqobatchi — Jahon bankining oʻz qora roʻyxati va boshqa banklarning oʻzaro chetlatishlarini ham oʻz ichiga olgan IDB roʻyxati bilan solishtiriladi: xavf radari tender ishtirokchilarini xuddi shunday tekshiradi.',
    saved: 'Saqlangan hamkorlaringiz',
    savedEmpty: 'Hozircha saqlangan hamkor yoʻq.',
    typed: 'Boshqa nomlarni tekshirish',
    label: 'Firma nomlari, har satrda bittadan ({max} tagacha)',
    submit: 'Nomlarni tekshirish',
    checking: 'Tekshirilmoqda…',
    invalid:
      'Har satrda bittadan 1–{max} ta nom kiriting, har biri 2–200 belgi: faqat harf, raqam, boʻsh joy va . , & ʼ " ( ) / + - belgilari.',
    asOf: 'Qora roʻyxatlar holati: {date} (eskiroq roʻyxat sanasi)',
    notChecked:
      'Tekshirilmadi: {reason} Roʻyxatlar yangilanmaguncha hech bir nom toza deb hisoblanmaydi.',
    columns: {
      name: 'Tekshirilgan nom',
      match: 'Moslik',
      listed: 'Roʻyxatdagi firma',
      list: 'Roʻyxat',
      period: 'Qachondan yoki qachongacha',
      link: 'Manba',
    },
    exact: 'Nomi bir xil',
    similar: 'Nomi oʻxshash: inson tekshirishi kerak',
    none: 'Roʻyxatlarda yoʻq',
    tooShort: 'Tekshirish uchun juda qisqa',
    list: '{source, select, worldbank {Jahon banki} idb {IDB} other {{source}}}',
    period: '{from} – {until}',
    periodOpen: '{from} sanasidan, muddatsiz',
    active: 'Bugun roʻyxatda.',
    ended: 'Muddati tugagan.',
    otherCountry: 'Boshqa mamlakat nomidan roʻyxatda.',
    open: 'Roʻyxatni ochish',
    note: 'Oʻxshash nom — bu chetlatish emas: xulosa qilishdan oldin manzil, roʻyxatdan oʻtish raqami va egalarini solishtiring. Nomi bir xil firma ham boshqa firma boʻlishi mumkin.',
  },
} as const satisfies LocaleMessages<typeof partnerScreeningProfileEn>;
