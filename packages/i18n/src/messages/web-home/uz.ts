import type { Messages } from '../../canonical.js';

export const webHomeUz = {
  meta: {
    title: 'Xalqaro taraqqiyot banklarining tenderlari',
    description:
      'Xalqaro taraqqiyot banklarining ochiq xarid eʼlonlari, buyurtmachi vaqt mintaqasidagi muddatlar va manbadan iqtibos keltiradigan muvofiqlik tekshiruvi.',
  },
  hero: {
    live: 'Sinxronlangan: {time}',
    title: 'Xalqaro taraqqiyot banklari tenderlari bir joyda',
    lead: 'Ochiq tenderlarni toping, har biri nimani talab qilishini koʻring va kompaniyangiz mos kelishini tekshiring. Har bir talab yonida manbadan iqtibos turadi.',
    searchLabel: 'Tenderlarni qidirish',
    searchPlaceholder: 'Nomi, loyiha, mamlakat yoki maʼlumotnoma raqami…',
    searchSubmit: 'Qidirish',
    browseAll: 'Barcha tenderlar',
    scopesLabel: 'Soha boʻyicha ochiq tenderlar',
    focusScope: 'Asosiy mintaqa',
    figuresLabel: 'Bugungi holat',
  },
  stats: {
    title: 'Bugungi holat',
    openNotices: 'Ochiq tenderlar',
    closingToday: 'Bugun yopiladi',
    countries: 'Mamlakatlar',
    totalNotices: 'Saqlangan eʼlonlar',
    since: '{year}-yildan beri',
    updated: 'Yangilangan: {time}',
    unavailable: 'Jonli koʻrsatkichlar hozircha mavjud emas.',
  },
  latest: {
    title: 'Sizga tegishli maʼlumotni toping',
    lead: 'Individual konsultantlar uchun eng yangi ochiq tanlovlar va tashkilotlar uchun tenderlar.',
    forecast: 'Xaridlar prognozi',
    jobs: 'Soʻnggi vakansiyalar',
    tenders: 'Soʻnggi tenderlar',
    viewAll: 'Hammasini koʻrish',
    jobsEmpty: 'Hozir konsultantlar uchun ochiq tanlovlar yoʻq.',
    tendersEmpty: 'Hozir ochiq tenderlar yoʻq.',
    unavailable: 'Bu roʻyxatni yuklab boʻlmadi.',
    today: 'bugun',
    yesterday: 'kecha',
  },
  sources: {
    title: 'Maʼlumotlar qayerdan olinadi',
    lead: 'Eʼlonlar taraqqiyot banklarining oʻz ochiq xarid portallaridan olinadi va har besh daqiqada yangilanishga tekshiriladi.',
    disclaimer:
      'Pintell ochiq eʼlonlarning nusxasini yuritadi va ularni eʼlon qiluvchi banklar bilan bogʻliq emas, ular tomonidan tasdiqlanmagan. Ariza berishdan oldin maʼlumotlarni manbada tekshiring.',
    connected: 'Ulangan manbalar',
    openNow: 'Hozir ochiq',
    lastSyncLabel: 'Soʻnggi sinxronlash',
    never: 'Hali sinxronlanmagan',
    details: 'Maʼlumot manbalari va litsenziyalar',
  },
  steps: {
    title: 'Qanday ishlaydi',
    lead: 'Birinchi qidiruvdan ariza berish qaroriga qadar har bir qadam bitta tender yozuvi ustida ishlaydi.',
    step: '{number}-qadam',
    findTitle: 'Toping',
    findBody:
      'Ochiq tenderlarni mamlakat, bank, soha va muddat boʻyicha saralang yoki qidiruvni saqlab, bildirishnomalar oling.',
    monitorTitle: 'Kuzating',
    monitorBody:
      'Saqlangan qidiruvlar yangi mos tender paydo boʻlganini xabar qiladi. Muddatlar buyurtmachi vaqt mintaqasiga bogʻlanadi va teskari sanaladi.',
    checkTitle: 'Tekshiring',
    checkBody:
      'Kompaniya profilingiz boʻyicha muvofiqlik tekshiruvini ishga tushiring. Yetishmayotgan hujjatlar va bajarilmagan chegaralar manbalari bilan roʻyxatlanadi.',
    decideTitle: 'Qaror qiling',
    decideBody:
      'Ariza berishdan oldin oʻxshash shartnomalar gʻoliblari va qoʻshma korxona uchun ehtimoliy hamkorlarni koʻrib chiqing.',
  },
  capabilities: {
    title: 'Pintell bilan nimalar qilish mumkin',
    lead: 'Konsalting firmalari, pudratchilar va yetkazib beruvchilarning tender jamoalari uchun yaratilgan.',
    searchTitle: 'Barcha ochiq tenderlar boʻyicha qidiruv',
    searchBody:
      'Eʼlonlarni mamlakat, bank, soha, xarid usuli va muddat boʻyicha saralang. Sahifa manzili barcha filtrlarni saqlaydi, shuning uchun qidiruvni xatchoʻpga qoʻshish yoki ulashish mumkin.',
    deadlinesTitle: 'Ishonchli muddatlar',
    deadlinesBody:
      'Har bir muddat buyurtmachi vaqt mintaqasidagi aniq vaqtga bogʻlanadi va teskari sanaladi. Eʼlonda vaqt koʻrsatilmagan boʻlsa, sahifa buni aytadi.',
    complianceTitle: 'Iqtiboslar bilan muvofiqlik tekshiruvi',
    complianceBody:
      'Malaka talablari eʼlon va uning hujjatlaridan oʻqiladi hamda kompaniyangiz profili bilan solishtiriladi. Har bir xulosa qaysi gapdan olingani bilan beriladi.',
    alertsTitle: 'Saqlangan qidiruvlar va bildirishnomalar',
    alertsBody:
      'Istalgan qidiruvni saqlang, yangi mos tender chiqqanda Pintell sizga xabar beradi. Tashriflar orasida muhim narsa oʻtkazib yuborilmaydi.',
    competitorsTitle: 'Raqobatchilar tahlili',
    competitorsBody:
      'Shartnoma natijalari kim gʻolib boʻlgani, yana kimlar baholangani va kim rad etilganini kompaniya, mamlakat va soha kesimida koʻrsatadi.',
    chatTitle: 'Arxiv asosidagi javoblar',
    chatBody:
      'Eʼlonlar, loyihalar va hujjatlar haqida oddiy tilda soʻrang. Har bir javob qaysi parchalar asosida tuzilganini koʻrsatadi.',
  },
  countries: {
    title: 'Asosiy mamlakatlar',
    lead: 'Asosiy mintaqadagi ochiq tenderlar, buyurtmachi mamlakati boʻyicha.',
    open: '{count, plural, other {# ta ochiq tender}}',
    none: 'Ochiq tender yoʻq',
    viewAll: 'Asosiy mintaqadagi barcha ochiq tenderlar',
  },
  cta: {
    title: 'Kompaniya profilingizni ishga soling',
    body: 'Tashkilotingizni roʻyxatdan oʻtkazing. Har bir yangi tashkilotni operator tasdiqlaydi; shundan soʻng muvofiqlik tekshiruvi, kontaktlar va hujjatlar butun jamoangiz uchun ochiladi.',
    register: 'Roʻyxatdan oʻtish',
    pricing: 'Narxlarni koʻrish',
  },
  gate: {
    metaTitle: 'XMI moliyalashtiradigan loyihalar uchun xaridlar tahlili',
    title: 'Pintellga xush kelibsiz',
    intro:
      'Pintell — XMI (xalqaro moliya institutlari) moliyalashtiradigan loyihalarga intilayotgan kompaniyalar uchun xaridlar tahlili platformasi: MDH mintaqasida ham, MDHdan xorijiy bozorlarga chiqishda ham.',
    solveTitle: 'Biz nimani hal qilamiz:',
    opportunitiesTitle: 'Koʻproq imkoniyatlar',
    opportunitiesBody: 'DevelopmentAid va shunga oʻxshash agregatorlarga qaraganda kengroq qamrov',
    bidsTitle: 'Puxtaroq takliflar',
    bidsBody: 'LOI yuborishdan oldin loyiha haqida chuqur tahliliy maʼlumot',
    peopleTitle: 'Kerakli mutaxassislar',
    peopleBody: 'RFP talablaringizga mos tanlangan asosiy ekspertlar',
    status:
      'Hozir platforma ishlab chiqish bosqichida: cheklangan miqdordagi pilot kompaniyalar bilan ishlayapmiz. Pilot hamkorlar ishga tushirilgandan keyin qatʼiy belgilangan narx va ekspert tanlashda ustuvorlikka ega boʻladi.',
    interested: 'Qiziqdingizmi? Quyida e-pochta manzilingizni qoldiring, siz bilan bogʻlanamiz.',
    form: {
      label: 'Aloqa formasi',
      name: 'Ism',
      email: 'E-pochta',
      message: 'Tavsif',
      messageHint: 'Ixtiyoriy: kompaniyangiz va nimaga qiziqayotganingiz haqida.',
      trap: 'Bu maydonni boʻsh qoldiring',
      submit: 'Yuborish',
      sending: 'Yuborilmoqda…',
      nameRequired: 'Ismingizni kiriting.',
      emailInvalid: 'Toʻgʻri e-pochta manzilini kiriting.',
      failed: 'Xabarni yuborib boʻlmadi. Qayta urinib koʻring.',
      throttled: 'Tarmogʻingizdan juda koʻp xabar yuborildi. Keyinroq qayta urinib koʻring.',
      sentTitle: 'Rahmat, xabaringiz yuborildi.',
      sentBody: 'Qoldirgan manzilingiz orqali siz bilan bogʻlanamiz.',
    },
  },
} as const satisfies Messages<'webHome'>;
