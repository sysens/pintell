import type { LocaleMessages } from '../../types.js';
import type { tenderRadarEn } from './radar.en.js';

export const tenderRadarUz = {
  radar: {
    title: 'Xavf signallari',
    description:
      'Shu eʼlon, uning gʻolibi, buyurtmachi tarixi va loyiha holati Bank qoidalari hamda eʼlon qilingan faktlar bilan tekshirildi. Signal — topshirishdan oldin aniqlab olinadigan savol, qonunbuzarlik isboti emas.',
    projectChecksPending:
      'Buyurtmachining tarixi va loyiha holati amaldagi qoidalar boʻyicha hali tekshirilmagan: bu tekshiruvlar quyida yoʻq, lekin bu toza degani emas.',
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
    millions: '{currency, select, USD {{amount} mln AQSh dollari} other {{amount} mln {currency}}}',
    noValue: '—',
    company: {
      title: 'Xavf signallari',
      description:
        'Firma nomi chetlatilganlar roʻyxati bilan solishtirildi va u qatnashgan, radar belgilagan shartnomalar koʻrsatildi. Signal — aniqlab olinadigan savol, qonunbuzarlik isboti emas.',
      sanctionsTitle: 'Chetlatilganlar roʻyxati',
      sanctionsNone: 'Roʻyxatda bu nom yoʻq (roʻyxat sanasi: {date}).',
      noList: 'Chetlatilganlar roʻyxati yuklanmagan.',
      active: 'Bugun roʻyxatda',
      ended: 'Muddati tugagan',
      barsBank: 'Jahon banki tenderlarida ishtirokni taqiqlaydi.',
      notEstablished: 'Jahon banki tenderlarini taqiqlashi aniqlanmagan.',
      similar: 'Oʻxshash nom: bu aynan oʻsha firma ekanini inson tasdiqlashi kerak.',
      otherCountry: 'Boshqa davlat bilan roʻyxatga olingan.',
      awardsTitle: 'Radar belgilagan shartnomalar',
      awardsSummary:
        '{checked, plural, other {Radar bu firmaning # ta shartnomasini oʻqidi}}; {flagged, plural, =0 {belgilangani yoʻq} other {# tasi belgilangan}}.',
      awardsNotRead: 'Radar bu firmaning Jahon banki shartnomalarini hali oʻqimagan.',
    },
    projectDescription:
      'Buyurtmachining xaridlar tarixi va loyiha holati Bank qoidalari, shu davlatdagi oʻxshash loyihalar va loyihaning oʻz hisobotlari bilan tekshirildi. Signal — topshirishdan oldin aniqlab olinadigan savol, qonunbuzarlik isboti emas.',
    projectPending:
      'Radar bu loyihani hali tekshirmagan. U har kuni barcha Jahon banki loyihalarini tekshiradi.',
    period: '{from} – {until}',
    periodOpen: '{from} – muddatsiz',
  },
} satisfies LocaleMessages<typeof tenderRadarEn>;
