import type { LocaleMessages } from '../../types.js';
import type { vendorProfileEn } from './vendor-profile.en.js';

export const vendorProfileUz = {
  vendorProfile: {
    title: 'Bildirilgan profil',
    description:
      'Tashkilot saytda oʻzi haqida bildirgan maʼlumotlar; muvofiqlik tekshiruvlari shular asosida hisoblanadi. Ularni faqat yetkazib beruvchi oʻzgartiradi.',
    notSaved: 'Tashkilot profilini hali saqlamagan, shuning uchun hech narsa bildirilmagan.',
    declared:
      '{valueTotal} ta qiymatdan {values} tasi va {collectionTotal} ta yozuv turidan {collections} tasi bildirilgan',
    saved: 'Oxirgi saqlangan',
    savedBy: '{time}, {name}',
    consented: 'Saqlashga rozilik',
    notConsented: 'Hali yoʻq',
    kind: 'Tashkilot turi',
    country: 'Roʻyxatdan oʻtgan mamlakat',
    sectors: 'Sohalar',
    countries: 'Ishlagan mamlakatlar',
    noneChosen: 'Tanlanmagan',
    scalars: 'Moliyaviy va huquqiy holat',
    otherValues: 'Boshqa bildirilgan qiymatlar',
    undeclared: 'Bildirilmagan',
    declaredNone: 'Bildirilgan: yoʻq',
    records: '{count, plural, other {# ta yozuv}}',
    money: '{amount} {currency}',
    yes: 'Ha',
    no: 'Yoʻq',
    collection: {
      contracts: 'Bajarilgan shartnomalar',
      experts: 'Asosiy mutaxassislar',
      certificates: 'Sertifikatlar',
      equipment: 'Uskunalar',
      languages: 'Tillar',
      assignments: 'Bajarilgan loyihalar',
      education: 'Taʼlim',
    },
    recordField: {
      contracts: {
        description: 'Tavsif',
        client: 'Buyurtmachi',
        country: 'Mamlakat',
        sector: 'Soha',
        value: 'Shartnoma qiymati',
        completed_year: 'Yakunlangan yili',
        successfully_completed: 'Muvaffaqiyatli yakunlangan',
        funded_by_ifi: 'XMI tomonidan moliyalashtirilgan',
      },
      experts: {
        name: 'Ismi',
        role: 'Roli',
        years_experience: 'Tajriba yillari',
        degree: 'Ilmiy daraja',
      },
      certificates: {
        name: 'Sertifikat',
        issuer: 'Bergan tashkilot',
        issued_year: 'Berilgan yili',
        valid_until_year: 'Amal qilish muddati (yil)',
      },
      equipment: {
        name: 'Nomi',
        quantity: 'Soni',
        owned: 'Oʻzlariniki (ijarada emas)',
      },
      languages: { language: 'Til', proficiency: 'Daraja' },
      assignments: {
        title: 'Loyiha',
        client: 'Buyurtmachi',
        country: 'Mamlakat',
        sector: 'Soha',
        role: 'Roli',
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
    },
    expertTitle: 'Bildirilgan ekspert profili',
    expertDescription:
      'Ekspert saytda oʻzi haqida bildirgan maʼlumotlar; yakka topshiriqlar uchun muvofiqlik tekshiruvlari shular asosida hisoblanadi. Ularni faqat ekspertning oʻzi oʻzgartiradi.',
    expertScalars: 'Malaka va holat',
    scalarField: {
      academic_degree_level: 'Eng yuqori ilmiy daraja (0 yoʻq, 1 bakalavr, 2 magistr, 3 doktor)',
      professional_certification: 'Kasbiy sertifikat',
    },
  },
} satisfies LocaleMessages<typeof vendorProfileEn>;
