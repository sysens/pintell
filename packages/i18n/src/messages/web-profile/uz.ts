import type { Messages } from '../../canonical.js';
import { expertCollectionsUz, expertProfileUz, expertRecordFieldsUz } from './expert.uz.js';

export const webProfileUz = {
  meta: {
    title: 'Kompaniya profili',
    description:
      'Tashkilotingiz oʻzi haqida bildirgan maʼlumotlar; har bir muvofiqlik tekshiruvi shunga asoslanadi.',
    lead: 'Har bir muvofiqlik tekshiruvi shu profil asosida hisoblanadi. Bilmagan maydoningizni boʻsh qoldiring: boʻsh maydon — bu savol, hech qachon “yoʻq” emas.',
  },
  readOnly:
    'Profilni faqat tashkilotingiz administratori oʻzgartira oladi. Siz uni shu yerda koʻrishingiz mumkin.',
  saved: 'Profil saqlandi.',
  unsaved: 'Saqlanmagan oʻzgarishlar bor.',
  basics: {
    title: 'Tashkilot',
    name: 'Nomi',
    nameRequired: 'Tashkilot nomini kiriting.',
    kind: 'Tashkilot turi',
    kindPlaceholder: 'Turini tanlang',
    kindRequired: 'Tashkilot turini tanlang.',
    country: 'Roʻyxatdan oʻtgan mamlakat',
    countryPlaceholder: 'Koʻrsatilmagan',
    sectors: 'Faoliyat sohalari ({max} tagacha)',
    countries: 'Ishlagan yoki ishlay oladigan mamlakatlaringiz (tanlangan: {count})',
    countriesFilter: 'Mamlakatni topish',
  },
  scalars: {
    title: 'Moliyaviy va huquqiy holat',
    hint: 'Summalar valyuta bilan kiritiladi: valyutasiz raqamni chegaraviy qiymat bilan solishtirib boʻlmaydi va u “aniqlanmagan” boʻlib qoladi.',
    bidSecurityHint:
      'Bitta tender uchun taqdim eta oladigan eng katta taklif taʼminoti (bank kafolati yoki garov). Bundan kattasini talab qiluvchi tenderlarda bu talab bajarilmagan deb koʻrsatiladi.',
  },
  field: {
    amountPlaceholder: 'Summa',
    currency: '{field} valyutasi',
    currencyPlaceholder: 'Valyuta',
    issue: {
      amount:
        'Summani raqamlarda, koʻpi bilan ikki kasr belgisi bilan kiriting (masalan, 2500000).',
      currency: 'Bu summaning valyutasini tanlang.',
      number: 'Raqam kiriting.',
      year: 'Toʻrt xonali yilni kiriting.',
      flag: 'Ha, yoʻq yoki javob berilmagan variantini tanlang.',
    },
    notDeclared: 'Koʻrsatilmagan',
  },
  collections: {
    stateLegend: 'Nimani bildirasiz: {collection}',
    state: {
      undeclared: 'Hali bildirilmagan',
      none: 'Bizda yoʻq',
      rows: 'Bizda bor',
    },
    rowsRequired: 'Kamida bitta yozuv qoʻshing yoki “Bizda yoʻq” ni tanlang.',
    row: '{number}-yozuv',
    removeRow: '{number}-yozuvni oʻchirish',
    addRow: 'Yozuv qoʻshish',
    contracts: {
      title: 'Bajarilgan shartnomalar',
      hint: 'Oʻxshash tajriba sifatida hisoblanadigan shartnomalar: qiymati, yili va XMI tomonidan moliyalashtirilganmi.',
    },
    experts: {
      title: 'Asosiy mutaxassislar',
      hint: 'Asosiy lavozimlarga taklif qila oladigan xodimlaringiz.',
    },
    certificates: {
      title: 'Sertifikatlar',
      hint: 'Tashkilotda mavjud sifat, ekologik va kasbiy sertifikatlar.',
    },
    equipment: {
      title: 'Uskunalar',
      hint: 'Oʻzingizga tegishli yoki ijaraga olishingiz mumkin boʻlgan texnika va uskunalar.',
    },
    ...expertCollectionsUz,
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
      owned: 'Oʻzimizniki (ijarada emas)',
    },
    ...expertRecordFieldsUz,
  },
  consent: {
    title: 'Birinchi saqlashdan oldin',
    body: 'Bu yerga kiritilgan maʼlumotlar tashkilotingiz uchun saqlanadi va faqat tenderlarni tekshirishda ishlatiladi. Boshqa yetkazib beruvchilar ularni hech qachon koʻrmaydi. Operatorlar ularni faqat qoʻllab-quvvatlash soʻrovini hal qilish uchun koʻrishi mumkin.',
    accept: 'Roziman, saqlash',
  },
  guard: {
    title: 'Saqlamasdan chiqasizmi?',
    body: 'Profildagi oʻzgarishlaringiz saqlanmagan va yoʻqoladi.',
    stay: 'Qolish va saqlash',
    leave: 'Saqlamasdan chiqish',
  },
  allSaved: 'Barcha oʻzgarishlar saqlangan.',
  discard: 'Oʻzgarishlarni bekor qilish',
  ...expertProfileUz,
  nav: {
    label: 'Profil boʻlimlari',
    declared: '{total} tadan {declared} tasi koʻrsatilgan',
    records: '{count, plural, other {# ta yozuv}}',
    sections: '{total} ta boʻlimdan {done} tasi toʻldirilgan',
  },
} as const satisfies Messages<'webProfile'>;
