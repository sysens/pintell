import type { LocaleMessages } from '../../types.js';
import type { keysEn } from './keys.en.js';

export const keysUz = {
  keys: {
    title: 'Talab kalitlari',
    description:
      'Talablar shu lugʻatdagi kalitlar ostida saqlanadi. Kanonik kalitlar Pintell bilan birga keladi va faqat nofaol qilinishi mumkin; “other:” kalitlari model lugʻatdan tashqarida topgan mezonlar boʻlib, biror kalitga birlashtirilishini kutadi.',
    caption: 'Talab kalitlari',
    count: '{count, plural, other {# ta kalit}}',
    filter: {
      search: 'Kalitlarni qidirish',
      searchPlaceholder: 'Kalit yoki yorliq',
      group: 'Guruh',
      pendingOnly: 'Faqat lugʻatga kiritilishini kutayotgan “other:” kalitlari',
      includeInactive: 'Nofaol kalitlarni ham koʻrsatish',
    },
    column: {
      key: 'Kalit',
      labels: 'Yorliqlar',
      group: 'Guruh',
      description: 'Tavsif',
      status: 'Holat',
      usage: 'Talablar',
      updated: 'Yangilangan',
      actions: 'Amallar',
    },
    language: { en: 'EN', uz: 'UZ', ru: 'RU' },
    canonical: 'Kanonik',
    awaitingPromotion: 'Lugʻatga kiritilishini kutmoqda',
    active: 'Faol',
    inactive: 'Nofaol',
    empty: 'Bu filtrlarga mos kalit yoʻq.',
    form: {
      key: 'Kalit',
      keyHint:
        'snake_case: kichik lotin harflari, raqamlar va pastki chiziq, harf bilan boshlanadi; 2 tadan 57 tagacha belgi.',
      labelEn: 'Inglizcha yorliq',
      labelUz: 'Oʻzbekcha yorliq',
      labelRu: 'Ruscha yorliq',
      description: 'Tavsif',
      descriptionHint: 'Ixtiyoriy. Talab nimani qamrashini bir-ikki gapda yozing.',
      group: 'Guruh',
      active: 'Faol',
      activeHint: 'Nofaol kalitlar ajratib olish modeliga endi taklif qilinmaydi.',
      canonicalNote:
        'Kanonik kalitlar Pintell bilan birga keladi: faqat faol yoki nofaolligi oʻzgaradi.',
      error: {
        required: 'Bu maydonni toʻldiring.',
        keyFormat:
          'snake_case yozing: kichik lotin harflari, raqamlar va pastki chiziq, harf bilan boshlansin.',
        tooLong: '1000 belgidan oshmasin.',
        invalid: 'Bu qiymat qabul qilinmaydi.',
        exists: 'Bunday nomli kalit allaqachon bor.',
      },
    },
    create: {
      button: 'Yangi kalit',
      title: 'Yangi talab kaliti',
      description: 'Kalit ajratib olish modeliga taklif qilinadigan lugʻatga qoʻshiladi.',
      submit: 'Kalitni yaratish',
      created: '{key} kaliti yaratildi.',
    },
    edit: {
      button: 'Tahrirlash',
      label: '{key} kalitini tahrirlash',
      title: '{key} kalitini tahrirlash',
      description: 'Oʻzgarishlar shu kalit ostidagi barcha talablarga taalluqli boʻladi.',
      submit: 'Oʻzgarishlarni saqlash',
      saved: '{key} kaliti saqlandi.',
      unchanged: 'Hali hech narsa oʻzgarmadi.',
    },
    remove: {
      button: 'Oʻchirish',
      title: '{key} kaliti oʻchirilsinmi?',
      body: 'Bu kalitdan hech bir talab foydalanmaydi. U lugʻatdan butunlay chiqariladi.',
      deleted: '{key} kaliti oʻchirildi.',
      inUse:
        'Bu kalitdan talablar foydalanadi, shuning uchun uni oʻchirib boʻlmaydi. Uning oʻrniga boshqa kalitga birlashtiring.',
    },
    merge: {
      button: 'Birlashtirish…',
      label: '{key} kalitini boshqa kalitga birlashtirish',
      title: '{key} kalitini boshqa kalitga birlashtirish',
      body: '{key} ostidagi barcha talablar siz tanlagan kalitga oʻtkaziladi, {key} esa oʻchiriladi.',
      target: 'Maqsad kalit',
      targetHint:
        'Uni yangi kalit sifatida lugʻatga kiritish uchun avval shu kalitni yarating, keyin unga birlashtiring.',
      moves: '{count, plural, other {# ta talab {target} kalitiga oʻtadi.}}',
      choose: 'Birlashtiriladigan kalitni tanlang.',
      submit: 'Birlashtirish',
      merged: '{count, plural, other {# ta talab {key} kalitiga oʻtkazildi.}}',
    },
  },
} satisfies LocaleMessages<typeof keysEn>;
