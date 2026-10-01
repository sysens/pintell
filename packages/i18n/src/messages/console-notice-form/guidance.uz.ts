import type { LocaleMessages } from '../../types.js';
import type { noticeFormGuidanceEn } from './guidance.en.js';

export const noticeFormGuidanceUz = {
  hint: {
    lines: 'Har birini yangi qatorga yozing.',
    country: 'Manbada inglizcha yozilganidek, masalan Uzbekistan.',
    countries: 'Har birini yangi qatorga yozing. Yuqoridagi mamlakat baribir qoʻshiladi.',
    funderName:
      'Moliyalashtiruvchi oʻzini qanday atasa, shunday: masalan, Asian Infrastructure Investment Bank.',
    bankNoticeNumber:
      'Bankning oʻz raqami, masalan 120545. Tender bank sinxronlashi yozadigan identifikatorni oladi va keyingi sinxronlashlar uni yangilaydi.',
    bankIdPreview: 'Tender {id} sifatida saqlanadi.',
    bankNumberFixed: 'Tender saqlangandan keyin oʻzgarmaydi.',
    sourceFixed: 'Oʻzgarmaydi: tender identifikatori shu bankning raqamidan olingan.',
    category: '“Pintell aniqlasin” yoʻnalishni tasniflagichga qoldiradi.',
    sectorLabels: 'Moliyalashtiruvchining oʻz soha nomlari, har biri yangi qatorda.',
    noticeType: 'Manbadagidek, masalan Request for Expression of Interest.',
    deadlineTime: 'Manbada koʻrsatilgan mahalliy vaqt, 24 soatlik format.',
    deadlineTimeZone:
      'IANA mintaqasi, masalan Asia/Tashkent. Boʻsh qolsa, moliyalashtiruvchi yoki mamlakat mintaqasi olinadi.',
    amount: 'Raqamlar, kasr qismi nuqta bilan.',
    currency: 'Uch harfli kod, masalan USD.',
    projectId: 'Faqat harflar, raqamlar va . _ : -, masalan P123456.',
    url: 'Toʻliq manzil, https:// bilan boshlanadi.',
    body: 'Eʼlon oʻquvchilar koʻradigan koʻrinishda. Eʼlon sahifalari ruxsat bermaydigan formatlash saqlashda olib tashlanadi.',
    inputs: 'Kishi-oyda boʻlmasa, masalan 160 ish kuni.',
    links:
      'Tender havola qilgan sahifa va fayllar. Ular bankning oʻz hujjatlari kabi yuklab olinib oʻqiladi.',
  },
  option: {
    classify: 'Pintell aniqlasin',
    yes: 'Ha',
    no: 'Yoʻq',
    apply: {
      none: 'Koʻrsatilmagan',
      portal: 'Moliyalashtiruvchi yoki qarz oluvchi portali',
      email: 'Elektron pochta',
    },
  },
  row: {
    add: {
      link: 'Havola qoʻshish',
      costItem: 'Xarajat bandi qoʻshish',
      criterion: 'Mezon qoʻshish',
      weight: 'Mutaxassis ulushi qoʻshish',
      position: 'Asosiy ekspert qoʻshish',
    },
    label: {
      link: '{index}-havola',
      costItem: '{index}-xarajat bandi',
      criterion: '{index}-mezon',
      weight: '{index}-mutaxassis ulushi',
      position: '{index}-asosiy ekspert',
    },
    empty: {
      link: 'Qoʻshiladigan havola yoʻq.',
      costItem: 'Xarajat bandlari koʻrsatilmagan.',
      criterion: 'Mezonlar koʻrsatilmagan.',
      weight: 'Mutaxassis ulushlari koʻrsatilmagan.',
      position: 'Asosiy ekspertlar koʻrsatilmagan.',
    },
  },
  problem: {
    required: 'Bu maydon majburiy.',
    tooLong: 'Koʻpi bilan {max} ta belgi yozing.',
    tooShort: 'Kamida {min} ta belgi yozing.',
    tooMany: 'Koʻpi bilan {max} ta yozuv mumkin.',
    tooSmall: 'Kamida {min} boʻlgan qiymat kiriting.',
    tooLarge: 'Koʻpi bilan {max} boʻlgan qiymat kiriting.',
    notBelow: '{max} dan kichik qiymat kiriting.',
    invalidUrl: 'http:// yoki https:// bilan boshlanadigan toʻliq manzil kiriting.',
    invalidDate: 'Toʻgʻri sana kiriting.',
    invalidNumber: 'Son kiriting, masalan 1500000 yoki 1500000.50.',
    wholeNumber: 'Butun son kiriting.',
    invalidTime: 'Vaqtni 24 soatlik SS:DD koʻrinishida kiriting.',
    invalidTimeZone: 'IANA vaqt mintaqasini kiriting, masalan Asia/Tashkent.',
    invalidCurrency: 'Uch harfli valyuta kodini kiriting, masalan USD.',
    invalidId: 'Faqat harflar, raqamlar va . _ : - ishlating; harf yoki raqam bilan boshlang.',
    invalidBankNumber: 'Bu tanlangan bank beradigan eʼlon raqami emas.',
    amountWithCurrency: 'Summa va valyutani birga kiriting.',
    deadlineNeedsDate: 'Muddat vaqti yoki mintaqasi uchun muddat sanasi kerak.',
    funderOnlyOther: 'Moliyalashtiruvchi nomi faqat “Boshqa” tanlanganda yoziladi.',
    bankNumberNeedsBank:
      'Bank eʼlon raqami uchun sinxronlanadigan banklardan biri tanlanishi kerak.',
    consultingOnly: 'Kichik toifa va “kim uchun” faqat konsalting tenderlarida boʻladi.',
    invalid: 'Bu qiymat qabul qilinmaydi.',
  },
} satisfies LocaleMessages<typeof noticeFormGuidanceEn>;
