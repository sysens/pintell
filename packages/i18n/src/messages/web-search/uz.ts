import type { Messages } from '../../canonical.js';

export const webSearchUz = {
  meta: {
    title: 'Arxivdan qidirish',
    description: 'Tender eʼlonlari, ularning hujjatlari va shartnomalardan parchalarni toping.',
    lead: 'Eʼlonlar, tender hujjatlari va shartnomalar boʻyicha maʼno va kalit soʻz orqali qidiring. Natijani manbasida oʻqish uchun uni oching.',
  },
  form: {
    label: 'Nimani qidiryapsiz?',
    placeholder: 'Masalan: Qirgʻizistonda yoʻl qurilishi uchun aylanma talabi',
    category: 'Soha',
    anyCategory: 'Barcha sohalar',
    subcategory: 'Konsalting yoʻnalishi',
    anySubcategory: 'Barcha konsalting yoʻnalishlari',
    sourceType: 'Qayerda topilgan',
    anySourceType: 'Eʼlonlar, hujjatlar va shartnomalar',
    submit: 'Qidirish',
    tooShort: 'Kamida ikkita belgi kiriting.',
  },
  results: {
    label: 'Qidiruv natijalari',
    count: '{count, plural, other {# ta natija}}, {ms} ms',
    idleTitle: 'Eʼlonlar, hujjatlar va shartnomalar boʻyicha qidiring',
    idleBody: 'Natijalarda mos kelgan parcha koʻrsatiladi; uni oʻz joyida oʻqish uchun oching.',
    noneTitle: 'Hech narsa topilmadi',
    noneBody: 'Boshqa soʻzlar yoki kengroq sohani sinab koʻring.',
    failed: 'Qidiruvni bajarib boʻlmadi.',
  },
  result: {
    page: '{page}-sahifa',
    read: 'Manbada oʻqish',
    openTender: 'Tenderni ochish',
    openList: 'Tenderlar roʻyxatini ochish',
  },
} as const satisfies Messages<'webSearch'>;
