import type { LocaleMessages } from '../../types.js';
import type { categoriesEn } from './categories.en.js';

export const categoriesUz = {
  categories: {
    title: 'Toifalarni tekshirish',
    description:
      'Eʼlonlarni toifasi bilan eksport qiling, jadvalda tuzating va faylni qayta import qiling.',
    rules: {
      title: 'Import qanday ishlaydi',
      columns:
        'Faqat notice_id, category va subcategory ustunlari oʻqiladi. Boshqa ustunlar eʼtiborga olinmaydi, shuning uchun faylda qaydlar qolishi mumkin.',
      allOrNothing:
        'Fayl yo toʻliq qoʻllanadi, yo umuman qoʻllanmaydi: import boshlanishi uchun har bir qator tekshiruvdan oʻtishi kerak.',
      manual:
        'Import qilingan qatorlar “qoʻlda belgilangan” boʻladi va avtomatik qayta tasniflashdan himoyalanadi.',
      unchanged:
        'Toifasi va quyi toifasi oʻzgarmagan qatorlar yozilmaydi, shuning uchun tahrirlanmagan eksportni import qilish hech narsani oʻzgartirmaydi.',
      limit: 'Bir importda koʻpi bilan {limit} ta qator boʻladi; kattaroq fayllarni boʻling.',
    },
    export: {
      title: 'Eksport',
      description:
        'Eʼlonlarni joriy toifasi bilan jadvalda tekshirish uchun CSV fayl sifatida yuklab oling.',
      category: 'Toifa',
      source: 'Kim tasniflagan',
      maxConfidence: 'Ishonch koʻpi bilan',
      maxConfidenceHint: '0 dan 1 gacha. Istalgan ishonch uchun boʻsh qoldiring.',
      publishedFrom: 'Chop etilgan sana (dan)',
      publishedTo: 'Chop etilgan sana (gacha)',
      limit: 'Qatorlar soni koʻpi bilan',
      limitHint: '1 dan {max} gacha.',
      delimiter: 'Ajratgich',
      comma: 'Vergul',
      semicolon: 'Nuqtali vergul (ruscha yoki oʻzbekcha Excel uchun)',
      submit: 'CSV yuklab olish',
      working: 'Fayl tayyorlanmoqda…',
      error: {
        confidence: '0 dan 1 gacha son kiriting.',
        date: 'Toʻgʻri sana kiriting.',
        range: 'Tugash sanasi boshlanish sanasidan oldin.',
        limit: '1 dan {max} gacha butun son kiriting.',
      },
      done: '{count, plural, other {# ta eʼlon yuklab olindi.}}',
      cut: 'Eksport limit bilan kesildi: bu filtrlarga {total} ta eʼlon mos keladi. Filtrlarni toraytiring yoki limitni oshiring.',
      none: 'Bu filtrlarga mos eʼlon yoʻq; hech narsa yuklab olinmadi.',
    },
    import: {
      title: 'Import',
      description: 'Tahrirlangan faylni tanlang. U yuborilishidan oldin shu yerda tekshiriladi.',
      file: 'CSV fayl',
      fileHint: 'Vergul, nuqtali vergul yoki tabulyatsiya bilan ajratilgan, UTF-8, {size} gacha.',
      reading: 'Fayl oʻqilmoqda…',
      size: '{value} MB',
      issue: {
        tooLarge: 'Fayl {size} dan katta.',
        unreadable: 'Faylni matn sifatida oʻqib boʻlmadi.',
        empty: 'Fayl boʻsh.',
        malformed: '{line}-qator: qoʻshtirnoqli katak yopilmagan.',
        missingColumns: 'Sarlavha qatorida yetishmaydi: {columns}.',
        noRows: 'Faylda sarlavha bor, lekin qatorlar yoʻq.',
        tooManyRows:
          'Faylda {count} ta qator bor; bir importda koʻpi bilan {limit} ta boʻladi. Faylni boʻling.',
      },
      summary:
        '{total, plural, other {# ta qator}}: {valid} tasi tayyor, {invalid} tasida xato, {duplicates} tasi takrorlangan.',
      shown: '{total} ta qatordan {shown} tasi koʻrsatilmoqda, muammoli qatorlar birinchi.',
      caption: 'Faylning tekshirilgan qatorlari',
      column: {
        line: 'Qator',
        noticeId: 'Eʼlon',
        category: 'Toifa',
        subcategory: 'Quyi toifa',
        check: 'Tekshiruv',
      },
      status: { valid: 'Tayyor', invalid: 'Xato', duplicate: 'Takror' },
      problem: {
        missingNoticeId: 'Eʼlon identifikatori boʻsh.',
        invalidNoticeId: 'Bu eʼlon identifikatori emas.',
        invalidCategory: '“{value}” toifa emas.',
        invalidSubcategory: '“{value}” quyi toifa emas.',
        subcategoryNotConsulting:
          'Quyi toifa faqat konsalting eʼlonlarida boʻladi; bu katakni tozalang.',
        duplicate: 'Xuddi shu eʼlon {line}-qatorda ham bor.',
      },
      blocked: 'Xato yoki takror boʻlgan har bir qatorni tuzating, soʻng faylni qaytadan tanlang.',
      submit: '{count, plural, other {# ta qatorni import qilish}}',
      confirmTitle: '{count, plural, other {# ta qator import qilinsinmi?}}',
      confirmBody:
        'Toifasi oʻzgargan qatorlar “qoʻlda belgilangan” boʻladi va avtomatik qayta tasniflashdan himoyalanadi. Oʻzgarmagan qatorlar yozilmaydi.',
      done: 'Import yakunlandi.',
      reset: 'Boshqa fayl tanlash',
    },
    result: {
      title: 'Import natijasi',
      received: 'Qabul qilindi',
      updated: 'Yangilandi',
      unchanged: 'Oʻzgarmadi',
      notFound: 'Topilmadi',
      duplicates: 'Takrorlar',
      errors: 'Qoʻllanmagan qatorlar',
      errorsNote: 'API xabar bergan, qoʻllanmagan dastlabki qatorlar.',
      caption: 'Qoʻllanmagan qatorlar',
      column: { line: 'Qator', noticeId: 'Eʼlon', reason: 'Sabab' },
      code: {
        not_found: 'Bunday identifikatorli eʼlon yoʻq.',
        duplicate: 'Eʼlon faylda bir necha marta uchraydi.',
      },
    },
  },
} satisfies LocaleMessages<typeof categoriesEn>;
