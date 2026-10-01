import type { LocaleMessages } from '../../types.js';
import type { expertFormPageEn } from './page.en.js';

export const expertFormPageUz = {
  page: {
    createTitle: 'Ekspert qoʻshish',
    createDescription:
      'Rezyumeni katalogda koʻrinishi kerak boʻlgan shaklda toʻldiring. * belgili maydonlar majburiy.',
    editTitle: '{name}: tahrirlash',
    editDescription: 'Saqlash butun profilni ushbu shakldagi maʼlumotlar bilan almashtiradi.',
    directory: 'Ekspertlar',
    create: 'Yangi ekspert',
    edit: 'Tahrirlash',
    notFound: 'Bu ekspert mavjud emas yoki oʻchirilgan.',
    back: 'Katalogga qaytish',
  },
  categoryStep: {
    title: '1-qadam (2 tadan): toifani tanlang',
    description:
      'Har bir ekspert bitta toifaga biriktiriladi. Bu inson qaysi toifa uchun qoʻshilayotganini tanlang; keyin rezyume shakli ochiladi.',
    listLabel: 'Faol toifalar',
    experts: '{count, plural, other {# ta ekspert}}',
    empty: 'Faol toifalar yoʻq.',
    emptyHint: 'Ekspert qoʻshishdan oldin toifa yarating yoki mavjudini qayta faollashtiring.',
    manage: 'Toifalarni boshqarish',
    unavailable: 'Havoladagi toifa faol emas. Boshqasini tanlang.',
  },
  actions: {
    create: 'Ekspertni qoʻshish',
    save: 'Oʻzgarishlarni saqlash',
    saving: 'Saqlanmoqda…',
    cancel: 'Bekor qilish',
    discardTitle: 'Saqlanmagan oʻzgarishlar bekor qilinsinmi?',
    discardBody: 'Ushbu shaklda kiritilgan oʻzgarishlar yoʻqoladi.',
    discard: 'Oʻzgarishlarni bekor qilish',
    keepEditing: 'Tahrirlashni davom ettirish',
  },
  status: {
    created: '“{name}” eksperti qoʻshildi.',
    updated: '“{name}” boʻyicha oʻzgarishlar saqlandi.',
    invalid: 'Baʼzi maydonlarni tuzatish kerak. Belgilangan maydonlarni toʻgʻrilab, qayta saqlang.',
    blockedDuplicate: 'Mos ekspert mavjud ekan, saqlash imkonsiz.',
    blockedChecking: 'Saqlashdan oldin takroriy yozuvlar tekshirilmoqda…',
    blockedUpload: 'Surat yuklanib boʻlgach, saqlash mumkin boʻladi.',
    saveFailed: 'Ekspert saqlanmadi.',
    photo: {
      unsupported: 'Surat JPEG, PNG yoki WebP formatida boʻlishi kerak.',
      too_big: 'Surat juda katta: koʻpi bilan 5 MB va har tomoni 8192 piksel.',
      upload_incomplete: 'Surat yuklanishi tugamadi. Uni qayta yuklang.',
      in_use: 'Bu suratdan boshqa ekspert foydalanmoqda. Yangi surat yuklang.',
      changed: 'Saqlash paytida surat oʻzgardi. Qayta saqlang.',
    },
  },
} satisfies LocaleMessages<typeof expertFormPageEn>;
