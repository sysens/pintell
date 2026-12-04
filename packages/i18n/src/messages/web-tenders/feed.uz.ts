import type { LocaleMessages } from '../../types.js';
import type { tenderFeedEn } from './feed.en.js';

export const tenderFeedUz = {
  modes: {
    focus: {
      title: 'Tenderlar',
      lead: 'Barcha mamlakatlardagi xalqaro banklar va donorlarning tenderlari. Roʻyxat ariza qabul qilinayotgan tenderlar bilan ochiladi; yopilganlarini koʻrish uchun «Holati» filtrida «Yopilgan»ni belgilang. Sahifa manzili barcha filtrlarni saqlaydi, shuning uchun qidiruvni xatchoʻpga qoʻshish yoki ulashish mumkin.',
      metaTitle: 'Tenderlar',
      metaDescription:
        'Jahon banki, OTB va YeTTBning ochiq va arxivdagi xarid eʼlonlarini mamlakat, soha, bank va muddat boʻyicha qidiring.',
    },
    archive: {
      title: 'Tenderlar',
      lead: 'Banklar eʼlon qiladigan barcha mamlakatlardagi ochiq va yopilgan barcha eʼlonlar nusxasi. Sahifa manzili barcha filtrlarni saqlaydi.',
      metaTitle: 'Tenderlar arxivi',
      metaDescription:
        'Jahon banki, OTB va YeTTBning ochiq va yopilgan barcha xarid eʼlonlari nusxasi: mamlakat, soha, bank va muddat boʻyicha qidiruv.',
    },
    forecasting: {
      title: 'Xaridlar prognozi',
      lead: 'Kelgusi ishlar: eʼlon qilingan, lekin ariza qabuli hali boshlanmagan xaridlar va banklar tayyorlayotgan loyihalardan kutilayotgan xaridlar. Tanlov eʼlon qilinishidan oldin arizaga tayyorlaning.',
      metaTitle: 'Xaridlar prognozi',
      metaDescription:
        'Jahon banki, OTB va YeTTBning kelgusi xaridlari: eʼlon qilingan xabarnomalar va tayyorlanayotgan loyihalar — ariza qabuli boshlanishidan oldin.',
    },
    job_board: {
      title: 'Konsultantlar uchun vakansiyalar',
      lead: 'Individual konsultantlar uchun ochiq tanlovlar, muddati eng yaqinlari birinchi.',
      metaTitle: 'Konsultantlar uchun vakansiyalar',
      metaDescription:
        'Jahon banki, OTB va YeTTBning individual konsultantlar uchun ochiq topshiriqlari, muddat boʻyicha saralangan.',
    },
  },
  feed: {
    modeLabel: 'Qaysi tenderlar koʻrsatilsin',
    tendersMode: 'Tenderlar',
    focusMode: 'Ochiq imkoniyatlar',
    archiveMode: 'Butun arxiv',
    forecastingMode: 'Prognoz',
    jobBoardMode: 'Vakansiyalar',
    flagsLabel: 'Asosiy hudud mamlakatlari',
    flagCount: '{country}: {count, plural, other {# ta ochiq tender}}',
    emptyFocus:
      'Mos ochiq tender yoʻq. Yopilganlari orasidan ham qidirish uchun «Holati» filtrida «Yopilgan»ni belgilang.',
    showArchive: 'Yopilganlari bilan qidirish',
  },
  stats: {
    label: 'Koʻrsatkichlar',
    openOpportunities: 'Ochiq imkoniyatlar',
    closingToday: 'Bugun yopiladi',
    countries: 'Mamlakatlar',
    categorised: 'Tasniflangan',
    categorisedHint: 'Sohasi aniqlanganlar ulushi',
    latestNotice: 'Soʻnggi eʼlon',
    noticesMirrored: 'Eʼlonlar nusxasi',
    currentlyOpen: 'Hozir ochiq',
    countriesRegions: 'Mamlakatlar va hududlar',
    archiveBackTo: 'Arxiv boshlanishi',
    none: '—',
  },
  archive: {
    label: 'Arxivni yuklash jarayoni',
    importing:
      'Tarixiy arxiv yuklanmoqda: {percent}% ({total, plural, other {# ta qismdan}} {done} tasi)',
    storedOf: '{total} ta eʼlondan {stored} tasi saqlandi',
    stored: '{stored} ta eʼlon saqlandi',
  },
  projectFilters: {
    title: 'Asosiy loyiha',
    teamLead: 'Bank loyiha rahbari',
    teamLeadHint: 'Ismning bir qismi',
    agency: 'Ijrochi tashkilot',
    status: 'Loyiha holati',
    statusAny: 'Istalgan holat',
    amountMin: 'Moliyalashtirish (dan), USD',
    amountMax: 'Moliyalashtirish (gacha), USD',
    hasProject: 'Faqat loyihasi nusxalangan tenderlar',
    hasDeadline: 'Faqat muddati eʼlon qilingan tenderlar',
    invalidAmount:
      'Moliyalashtirishni butun AQSh dollarida kiriting; yuqori chegara quyi chegaradan kichik boʻlmasin.',
  },
} as const satisfies LocaleMessages<typeof tenderFeedEn>;
