import type { LocaleMessages } from '../../types.js';
import type { expertCollectionsEn, expertProfileEn, expertRecordFieldsEn } from './expert.en.js';

export const expertProfileUz = {
  expert: {
    meta: {
      title: 'Ekspert profili',
      description:
        'Ekspert sifatida oʻzingiz haqingizda bildirgan maʼlumotlar; har bir muvofiqlik tekshiruvi shunga asoslanadi.',
      lead: 'Yakka konsultantlar uchun har bir muvofiqlik tekshiruvi shu profil asosida hisoblanadi. Bilmagan maydoningizni boʻsh qoldiring: boʻsh maydon — bu savol, hech qachon “yoʻq” emas.',
    },
    basics: {
      title: 'Siz haqingizda',
      name: 'Toʻliq ism',
      nameRequired: 'Toʻliq ismingizni kiriting.',
      kind: 'Hisob turi',
      country: 'Yashash mamlakati',
      sectors: 'Faoliyat sohalaringiz ({max} tagacha)',
      countries: 'Ishlagan yoki ishlay oladigan mamlakatlaringiz (tanlangan: {count})',
    },
    scalars: {
      title: 'Malaka va holat',
      hint: 'Faqat rezyume, diplom va sertifikatlaringiz bilan tasdiqlay oladigan narsalarni koʻrsating.',
    },
    scalarField: {
      general_experience_years: 'Kasbiy tajriba yillari',
      not_debarred: 'Hech bir taraqqiyot banki tomonidan chetlatilmagan',
      academic_degree_level: 'Eng yuqori ilmiy daraja',
      nationality: 'Fuqarolik',
      professional_certification: 'Kasbiy sertifikatga ega',
      professional_license: 'Faoliyat yuritish litsenziyasiga ega',
      no_conflict_of_interest: 'Buyurtmachi bilan manfaatlar toʻqnashuvi yoʻq',
    },
    degreeLevel: {
      none: 'Ilmiy daraja yoʻq',
      bachelor: 'Bakalavr',
      master: 'Magistr',
      doctorate: 'Fan doktori (PhD)',
    },
    proficiency: {
      basic: 'Boshlangʻich',
      working: 'Ish darajasida',
      fluent: 'Erkin',
      native: 'Ona tili',
    },
    certificatesHint: 'Sizda mavjud kasbiy sertifikatlar va ularni bergan tashkilotlar.',
    consentBody:
      'Bu yerga kiritilgan maʼlumotlar hisobingiz uchun saqlanadi va faqat tenderlarni tekshirishda ishlatiladi. Boshqa foydalanuvchilar ularni hech qachon koʻrmaydi. Operatorlar ularni faqat qoʻllab-quvvatlash soʻrovini hal qilish uchun koʻrishi mumkin.',
  },
} satisfies LocaleMessages<typeof expertProfileEn>;

export const expertCollectionsUz = {
  languages: {
    title: 'Tillar',
    hint: 'Ishlay oladigan tillaringiz va har biridagi darajangiz.',
  },
  assignments: {
    title: 'Bajarilgan loyihalar',
    hint: 'Oʻzingiz ishlagan loyihalar: rolingiz, buyurtmachi, yillar va XMI tomonidan moliyalashtirilganmi.',
  },
  education: {
    title: 'Taʼlim',
    hint: 'Ilmiy darajalaringiz, mutaxassislik va oʻquv muassasasi bilan.',
  },
} satisfies LocaleMessages<typeof expertCollectionsEn>;

export const expertRecordFieldsUz = {
  languages: { language: 'Til', proficiency: 'Daraja' },
  assignments: {
    title: 'Loyiha',
    client: 'Buyurtmachi',
    country: 'Mamlakat',
    sector: 'Soha',
    role: 'Rolingiz',
    start_year: 'Boshlangan yili',
    end_year: 'Tugagan yili',
    funded_by_ifi: 'XMI tomonidan moliyalashtirilgan',
  },
  education: {
    degree: 'Daraja',
    field: 'Mutaxassislik',
    institution: 'Oʻquv muassasasi',
    year: 'Berilgan yili',
  },
} satisfies LocaleMessages<typeof expertRecordFieldsEn>;
