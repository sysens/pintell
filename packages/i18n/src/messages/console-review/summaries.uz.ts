import type { LocaleMessages } from '../../types.js';
import type { summariesEn } from './summaries.en.js';

export const summariesUz = {
  summaries: {
    list: {
      title: 'Xulosalarni tekshirish',
      description:
        'Ishonchi 70% dan past boʻlgan oʻqishlar — tenderning ish hajmi xulosasi, baholash mezonlari va talab qilinadigan hujjatlari — shu yerda eng eskisidan boshlab kutadi. Siz qaror qilmaguningizcha yetkazib beruvchilar ularni “tekshiruvni kutmoqda” belgisi bilan koʻradi; rad etilgan xulosa koʻrsatilmaydi.',
      requirementQueue: 'Talablarni tekshirish navbati',
      caption: 'Ish hajmi xulosalari',
      status: 'Tekshiruv',
      search: 'Qidirish',
      searchPlaceholder: 'Eʼlon raqami yoki nomi',
      notice: 'Tender',
      confidence: 'Ishonch',
      noConfidence: 'Koʻrsatilmagan',
      rows: 'Yonida oʻqilganlar',
      rowsValue: '{criteria, plural, other {# ta mezon}}, {documents, plural, other {# ta hujjat}}',
      updated: 'Oʻqilgan',
      queueEmpty: 'Tekshiruvni kutayotgan xulosa yoʻq.',
      empty: 'Bu filtrlarga mos xulosa yoʻq.',
    },
    detail: {
      back: 'Xulosalarni tekshirish',
      description:
        'Oʻqishdagi xatolarni tuzating va tasdiqlang, oʻqilganicha tasdiqlang yoki rad eting. Iqtiboslar manbaning oʻz soʻzlari, ularni tahrirlab boʻlmaydi.',
      note: 'Tekshiruv izohi: {note}',
      confidence: 'Ishonch',
      openNotice: 'Eʼlonni ochish',
    },
    editor: {
      scopeTitle: 'Ish hajmi',
      scopeDescription:
        'Bir xil xulosa har bir tilda oʻsha tilga xos tarzda yozilgan. Yetkazib beruvchilar oʻz interfeysi tilidagisini oʻqiydi.',
      language: {
        en: 'Inglizcha',
        uz: 'Oʻzbekcha',
        ru: 'Ruscha',
      },
      criteriaTitle: '{count, plural, other {# ta baholash mezoni}}',
      criterion: 'Mezon',
      weight: 'Ulushi, %',
      noCriteria: 'Birorta baholash mezoni oʻqilmagan.',
      documentsTitle: '{count, plural, other {# ta talab qilinadigan hujjat}}',
      document: 'Topshiriladigan hujjat',
      noDocuments: 'Birorta talab qilinadigan hujjat oʻqilmagan.',
    },
    decision: {
      approve: 'Tasdiqlash',
      approveCorrected: 'Tuzatishlar bilan tasdiqlash',
      approveTitle: 'Bu oʻqish oʻqilganicha tasdiqlansinmi?',
      approveBody: 'Yetkazib beruvchilar undagi “tekshiruvni kutmoqda” belgisini boshqa koʻrmaydi.',
      approveCorrectedTitle: 'Tuzatishlaringiz saqlanib, tasdiqlansinmi?',
      approveCorrectedBody:
        'Yetkazib beruvchilar tuzatilgan matnni darhol, “tekshiruvni kutmoqda” belgisisiz koʻradi. Audit jurnali oʻqishning avvalgi matnini saqlaydi.',
      reject: 'Rad etish',
      rejectTitle: 'Bu oʻqish rad etilsinmi?',
      rejectBody:
        'Tender qayta oʻqilmaguncha ish hajmi xulosasi yetkazib beruvchilarga koʻrsatilmaydi. Unda nima notoʻgʻri ekanini yozing.',
      note: 'Oʻqishda nima notoʻgʻri',
      problem: {
        emptySummary: 'Tuzatishni tasdiqlashdan oldin xulosani uchala tilda ham yozing.',
        emptyRow: 'Mezon yoki hujjat boʻsh qolmasligi kerak.',
        badWeight: 'Ulush 0 dan 100 gacha boʻlgan son boʻladi yoki boʻsh qoladi.',
      },
      approved: 'Oʻqish tasdiqlandi.',
      corrected: 'Tuzatishlaringiz saqlandi va oʻqish tasdiqlandi.',
      rejected: 'Oʻqish rad etildi.',
    },
  },
} satisfies LocaleMessages<typeof summariesEn>;
