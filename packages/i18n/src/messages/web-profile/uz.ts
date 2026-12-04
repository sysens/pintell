import type { Messages } from '../../canonical.js';
import { profileRecordLabelsUz, profileScalarLabelsUz } from '../profile-fields/uz.js';
import { evidenceProfileUz } from './evidence.uz.js';
import { expertCollectionsUz, expertProfileUz, expertRecordFieldsUz } from './expert.uz.js';
import { partnerScreeningProfileUz } from './partner-screening.uz.js';
import { partnersProfileUz } from './partners.uz.js';
import { companyCollectionsUz, profileSectionsUz } from './sections.uz.js';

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
    sectors: 'Ishlaydigan tender toifalaringiz ({max} tagacha)',
    countries: 'Ishlagan yoki ishlay oladigan mamlakatlaringiz (tanlangan: {count})',
    countriesFilter: 'Mamlakatni topish',
  },
  ...profileSectionsUz,
  scalarField: profileScalarLabelsUz,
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
      date: 'Sanani YYYY-MM-DD koʻrinishida kiriting.',
      code: 'Roʻyxatdan qiymat tanlang.',
      unknown_code: 'Roʻyxatdan qiymat tanlang: erkin matnni mezon bilan solishtirib boʻlmaydi.',
      unknown_evidence: 'Tanlangan hujjat endi saqlanmayapti. Boshqasini tanlang.',
      duplicate_contract: 'Bu shartnoma raqami boshqa loyihada allaqachon kiritilgan.',
      wrong_type: 'Qiymat maydon kutgan turda emas; uni qaytadan kiriting.',
    },
    notDeclared: 'Koʻrsatilmagan',
    listHint: 'Har bir qatorga bittadan.',
    chosen: '{count, plural, =0 {Hech narsa tanlanmagan} other {# ta tanlangan}}',
    filter: 'Roʻyxatdan topish',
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
    ...companyCollectionsUz,
    ...expertCollectionsUz,
  },
  recordField: {
    ...profileRecordLabelsUz,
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
  ...evidenceProfileUz,
  ...partnersProfileUz,
  ...partnerScreeningProfileUz,
  ...expertProfileUz,
  nav: {
    label: 'Profil boʻlimlari',
    declared: '{total} tadan {declared} tasi koʻrsatilgan',
    records: '{count, plural, other {# ta yozuv}}',
    sections: '{total} ta boʻlimdan {done} tasi toʻldirilgan',
    documents: '{count, plural, =0 {Hozircha hujjat yoʻq} other {# ta hujjat}}',
  },
} as const satisfies Messages<'webProfile'>;
