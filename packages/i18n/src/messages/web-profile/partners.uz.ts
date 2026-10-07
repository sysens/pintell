import type { LocaleMessages } from '../../types.js';
import type { partnersProfileEn } from './partners.en.js';

export const partnersProfileUz = {
  partners: {
    title: 'QK hamkorlari',
    lead: 'Birga tenderda qatnashishga tayyor firmalar. Har birini oʻz profilingizdagi maydonlar bilan tasvirlang: shunda tenderning muvofiqlik sahifasida u bilan qoʻshma korxona saralashdan oʻtadimi yoki yoʻqmi, koʻrinadi.',
    readOnly: 'Hamkorlarni faqat tashkilotingiz administratori qoʻsha yoki oʻzgartira oladi.',
    empty:
      'Hozircha hamkorlar yoʻq. Birga ishlagan yoki birga qatnashishga tayyor firmani qoʻshing.',
    add: 'Hamkor qoʻshish',
    count: '{max} tadan {count} ta hamkor',
    limit:
      'Koʻpi bilan {max} ta hamkor saqlash mumkin; boshqasini qoʻshish uchun bittasini oʻchiring.',
    relationship: {
      past_jv: 'Avvalgi QK hamkori',
      prospective: 'Boʻlajak hamkor',
      subconsultant: 'Subkonsultant',
    },
    summary:
      '{projects, plural, =0 {Loyihalar yoʻq} other {# ta loyiha}} · {years, plural, =0 {aylanma yillari yoʻq} other {# yillik aylanma}}',
    noCountry: 'Mamlakat koʻrsatilmagan',
    updated: 'Yangilangan: {date}',
    view: 'Ochish: {name}',
    edit: 'Tahrirlash: {name}',
    remove: 'Oʻchirish: {name}',
    removeTitle: '{name} oʻchirilsinmi?',
    removeBody:
      'Bu hamkor haqida kiritgan barcha maʼlumotlaringiz oʻchiriladi va tender sahifalari uni qoʻshma korxona simulyatsiyasi uchun taklif qilmaydi.',
    removeConfirm: 'Hamkorni oʻchirish',
    removed: 'Hamkor oʻchirildi.',
    saved: 'Hamkor saqlandi.',
    form: {
      addTitle: 'QK hamkorini qoʻshish',
      lead: 'Hamkorni oʻz profilingiz atamalarida tasvirlang. Fakt faqat dalil omboringizdagi hujjat bilan tasdiqlangandagina tasdiqlangan hisoblanadi; aks holda u daʼvo boʻlib qoladi.',
      name: 'Hamkor nomi',
      nameRequired: 'Hamkor nomini kiriting.',
      country: 'Roʻyxatdan oʻtgan mamlakat',
      countryPlaceholder: 'Koʻrsatilmagan',
      relationship: 'Hamkorni qayerdan bilasiz',
      capability: 'Hamkor nima beradi',
      capabilityLead:
        'Siz qatnashadigan tenderlar soʻraydigan maʼlumotlarni toʻldiring. Qoʻshma korxona uchun eng muhimi — yillar boʻyicha aylanma va loyihalar.',
      saveIssues: 'Hamkor saqlanmadi. Quyidagi maydonlarni tuzatib, qayta saqlang:',
      invalid: 'Ayrim maydonlarni tuzatish kerak: ular quyida belgilangan.',
      save: 'Hamkorni saqlash',
    },
  },
  screening: {
    title: 'Sanksiyalar boʻyicha tekshiruv',
    lead: 'Har hafta va profil har safar saqlangandan keyin firmangiz nomlari taraqqiyot banklarining qora roʻyxatlari bilan solishtiriladi.',
    notYet: 'Hali tekshirilmagan. Tekshiruv har hafta va profil saqlangandan keyin oʻtkaziladi.',
    clear: 'Oʻxshash nom topilmadi',
    clearBody: 'Firmangiz nomlarining birortasi ham roʻyxatlardagi nomlarga yaqin emas.',
    possible: 'Ehtimoliy moslik — tekshiring',
    possibleBody:
      'Roʻyxatdagi nom firmangiz nomlaridan biriga oʻxshaydi. Ehtimoliy moslik — bu xulosa emas: nomlar lotin va kirillda turlicha yoziladi, shuning uchun ularni inson solishtirishi kerak.',
    checkedAt: 'Tekshirilgan: {date}',
    sources: 'Oʻqilgan roʻyxatlar: {sources}',
    matches: 'Tekshirish kerak boʻlgan nomlar',
    match: {
      listed: 'Roʻyxatdagi nom',
      yours: 'Oʻxshagan nomingiz',
      score: 'Oʻxshashlik',
      sanctionedBy: 'Sanksiya qoʻllagan',
      nationality: 'Mamlakat',
      until: 'Muddati',
      ongoing: 'Amalda',
      source: 'Roʻyxat',
      notStated: 'Koʻrsatilmagan',
    },
    responsibility:
      'Faqat maʼlumot uchun. Quyidagi chetlatilmaganlik deklaratsiyasi uchun javobgarlik firmangizda qoladi.',
  },
} as const satisfies LocaleMessages<typeof partnersProfileEn>;
