import type { LocaleMessages } from '../../types.js';
import type { tenderRadarEn } from './radar.en.js';

export const tenderRadarUz = {
  radar: {
    title: 'Xavf signallari',
    description:
      'Shu eʼlon, uning gʻolibi, buyurtmachi tarixi va loyiha holati Bank qoidalari hamda eʼlon qilingan faktlar bilan tekshirildi. Signal — topshirishdan oldin aniqlab olinadigan savol, qonunbuzarlik isboti emas.',
    pending:
      'Radar bu eʼlonni hali tekshirmagan. Eʼlon Pintellga tushganidan keyin bir kun ichida tekshiradi.',
    none: 'Signal yoʻq: ishga tushgan barcha tekshiruvlar hech narsa topmadi.',
    summary: 'Darajalar boʻyicha signallar',
    columns: {
      level: 'Daraja',
      check: 'Tekshiruv',
      found: 'Nima topildi',
      basis: 'Asos',
    },
    scopeCount: '{count, plural, =0 {signal yoʻq} other {# ta signal}}',
    evidence: '{count, plural, one {Manba matni} other {Manba matnlari ({count})}}',
    openSource: 'Manbani ochish',
    page: '{page}-bet',
    clear: '{count, plural, other {# ta tekshiruv hech narsa topmadi}}',
    notChecked: '{count, plural, other {# ta tekshiruv ishga tushmadi}}',
    more: '{count, plural, other {yana # ta topilma koʻrsatilmagan}}',
    computed: 'Hisoblangan: {date}, qoidalar versiyasi: {version}',
    compared: 'Loyihaning {notices} ta eʼloni va {awards} ta gʻolib eʼloni solishtirildi',
    sanctionsAsOf: 'Chetlatilganlar roʻyxati sanasi: {date}',
    isr: 'Amalga oshirish hisoboti № {sequence}, sana: {date}',
    millions: '{amount} mln AQSh dollari',
    noValue: '—',
    period: '{from} – {until}',
    periodOpen: '{from} – muddatsiz',
  },
} satisfies LocaleMessages<typeof tenderRadarEn>;
