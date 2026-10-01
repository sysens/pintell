import type { LocaleMessages } from '../../types.js';
import type { ingestionActionsEn } from './actions.en.js';

export const ingestionActionsUz = {
  actions: {
    title: 'Qoʻlda ishga tushirish',
    description:
      'Jadvalni kutmasdan vazifani hozir navbatga qoʻying. API uni kim boshlaganini qayd etadi.',
    sync: {
      heading: 'Manbani sinxronlash',
      description:
        'Barcha maydonlar ixtiyoriy: boʻsh maydon jadval ishlatadigan qiymatni bildiradi. Toraytirilgan sinxronlash muntazam sinxronlashning oʻrnini bosmaydi.',
      source: 'Manba',
      pages: 'Sahifalar',
      pagesHintAdb: 'ADB uchun koʻpi bilan {max} ta.',
      default: 'Standart',
      country: 'Mamlakat',
      countryPlaceholder: 'Uzbekistan',
      methodCode: 'Usul kodi',
      methodCodePlaceholder: 'QCBS',
      rows: 'Sahifadagi qatorlar',
      narrowHint:
        'Mamlakat va usul kodi Jahon banki sinxronlashini toraytiradi va Jahon banki yozganidek kiritiladi; boʻsh qolsa, barcha fokus mamlakatlar oʻqiladi.',
      refreshProfiles:
        'Barcha ochiq profil sahifalarini qayta oʻqish (profillarni oʻqish usuli oʻzgargandan keyin)',
      invalidCount: 'Vazifa chegarasidagi butun sonni kiriting.',
      invalidText: 'Koʻpi bilan 100 ta belgi kiriting.',
      invalidMethod: 'Faqat harflar, raqamlar, chiziqcha va pastki chiziq, koʻpi bilan 20 ta.',
      invalidRows: '1 dan 500 gacha qator.',
      button: 'Sinxronlash: {source}',
      confirmTitle: '{source} hozir sinxronlansinmi?',
      confirmBody:
        '{source} roʻyxatlarini koʻrib chiqish navbatga qoʻyiladi. U manba sahifalarini oʻqiydi va saqlangan eʼlonlarni yangilaydi.',
      confirmBodyNarrowed:
        '{filters} boʻyicha toraytirilgan {source} sinxronlashi navbatga qoʻyiladi.',
      confirmBodyRefresh:
        'Barcha ochiq profil sahifalarini qayta oʻqiydigan {source} sinxronlashi navbatga qoʻyiladi: har bir ochiq eʼlon uchun bitta soʻrov.',
    },
    backfill: {
      heading: 'Arxivni yuklash',
      description: 'Navbatdagi kutilayotgan qismlar yoki kaliti koʻrsatilgan bitta qism.',
      partitionKey: 'Qism kaliti',
      partitionKeyPlaceholder: 'country:Uzbekistan',
      partitionKeyInvalid: 'Koʻpi bilan 200 ta belgi.',
      pages: 'Sahifalar',
      button: 'Keyingi qismlarni ishga tushirish',
      buttonPartition: 'Shu qismni ishga tushirish',
      confirmTitle: 'Arxivni yuklash hozir ishga tushirilsinmi?',
      confirmBody: 'Jahon banki arxivining navbatdagi kutilayotgan qismlari koʻrib chiqiladi.',
      confirmBodyPartition: '«{partition}» qismi joriy siljishdan boshlab koʻrib chiqiladi.',
    },
    enrich: {
      heading: 'Boyitish',
      button: 'Tanlangan bosqichlarni ishga tushirish',
      steps: 'Bosqichlar',
      limit: 'Har bosqichdagi qatorlar',
      limitHint: 'Har bir bosqich oʻz chegarasini saqlaydi; boʻsh qolsa, jadval hajmi ishlatiladi.',
      confirmTitle: '{count, plural, other {# ta boyitish bosqichi}} ishga tushirilsinmi?',
      confirmBody:
        'Navbatga qoʻyiladi: {steps}. Veb-saytlar va jamoa rahbarlarini qidirish pullik qidiruv va model API larini chaqiradi.',
      noneSelected: 'Kamida bitta bosqichni tanlang.',
    },
    extract: {
      heading: 'Talablarni ajratib olish',
      button: 'Ochiq eʼlonlardan ajratib olish',
      limit: 'Eʼlonlar',
      limitInvalid: '1 dan {max} gacha.',
      confirmTitle: 'Talablarni ajratib olish navbatga qoʻyilsinmi?',
      confirmBody: 'Ochiq eʼlonlarning navbatdagi toʻplami sozlangan qatlamlar bilan oʻqiladi.',
      force: 'Allaqachon oʻqilgan eʼlonlarni ham qayta oʻqish',
      confirmBodyForce:
        'Ochiq eʼlonlarning navbatdagi toʻplami, shu chuqurlikda allaqachon oʻqilganlari bilan birga, qayta oʻqiladi. Model chaqiruvlari pullik.',
    },
  },
  job: {
    loading: '{id} vazifasi navbatga qoʻyildi…',
    label: '{id} vazifasi',
    state: {
      waiting: 'Kutmoqda',
      delayed: 'Kechiktirilgan',
      active: 'Bajarilmoqda',
      completed: 'Bajarildi',
      failed: 'Xato bilan tugadi',
      missing: 'Topilmadi',
    },
    missing: 'Navbatda bu vazifa endi yoʻq: tugagan vazifalar bir kun saqlanadi.',
  },
} satisfies LocaleMessages<typeof ingestionActionsEn>;
