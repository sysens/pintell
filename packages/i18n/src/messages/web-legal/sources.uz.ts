import type { LocaleMessages } from '../../types.js';
import type { legalSourcesEn } from './sources.en.js';

export const legalSourcesUz = {
  shared: {
    updated: 'Oxirgi yangilanish: {date}',
    contents: 'Ushbu sahifada',
    contact: 'Aloqa',
  },
  sources: {
    metaTitle: 'Maʼlumot manbalari',
    metaDescription:
      'Pintell eʼlonlarni oladigan nashr etuvchilar, ularning litsenziyalari, maʼlumotlarning yangiligi va Pintell ularga nima qoʻshishi.',
    title: 'Maʼlumot manbalari',
    intro:
      'Pintell quyidagi nashr etuvchilarning eʼlonlarini oladi. Har bir eʼlon sahifasi asl manbaga havola qiladi, shuning uchun har qanday tafsilotni manbada tekshirish mumkin.',
    worldbankTitle: 'Jahon banki guruhi',
    worldbankBody:
      'Jahon bankining ochiq API va loyiha sahifalaridan olingan xarid eʼlonlari, loyihalar va loyiha hujjatlari; Creative Commons Attribution 4.0 (CC BY 4.0) litsenziyasi asosida foydalaniladi.',
    adbTitle: 'Osiyo taraqqiyot banki',
    adbBody:
      'adb.org saytida eʼlon qilingan konsalting xizmatlari va xarid eʼlonlari; OTB foydalanish shartlari asosida foydalaniladi.',
    ebrdTitle: 'Yevropa tiklanish va taraqqiyot banki',
    ebrdBody: 'YeTTB mijozlarining elektron xarid portalida (ECEPP) eʼlon qilingan eʼlonlar.',
    freshnessTitle: 'Maʼlumotlar qanchalik yangi',
    freshnessBody:
      'Har bir manba har besh daqiqada yangilanishga tekshiriladi. Jadvalda bazaning joriy holati koʻrsatilgan.',
    tableCaption: 'Har bir manbaning joriy holati',
    source: 'Manba',
    notices: 'Eʼlonlar',
    open: 'Ochiq',
    lastSync: 'Soʻnggi sinxronlash',
    lastRun: 'Soʻnggi ishga tushirish',
    never: 'Hali yoʻq',
    unavailable: 'Joriy koʻrsatkichlar hozircha mavjud emas.',
    addedTitle: 'Pintell nima qoʻshadi',
    addedBody:
      'Har bir eʼlon uchun soha, eʼlon imkon bergan joyda aniq vaqtga keltirilgan muddatlar, eʼlon matnidan yigʻilgan kontaktlar va manbadan iqtibos bilan oʻqilgan malaka talablari. Avtomatik tayyorlangan hamma narsa shunday deb belgilanadi.',
    correctionsTitle: 'Tuzatishlar',
    correctionsBody:
      'Agar eʼlon notoʻgʻri koʻrsatilgan boʻlsa yoki kontaktni olib tashlash kerak boʻlsa, eʼlon manzilini koʻrsatib bizga xabar bering.',
    correctionsContact: '{email} manziliga yozing.',
  },
} as const satisfies LocaleMessages<typeof legalSourcesEn>;
