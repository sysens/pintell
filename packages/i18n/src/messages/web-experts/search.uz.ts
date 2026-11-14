import type { LocaleMessages } from '../../types.js';
import type { expertSearchEn } from './search.en.js';

export const expertSearchUz = {
  search: {
    title: 'Tender uchun ekspert topish',
    lead: 'Qiziqish bildirish soʻrovi (REOI), takliflar soʻrovi (RFP) yoki texnik topshiriqni (TOR) yuklang. Pintell hujjat qaysi lavozimlarni talab qilishini oʻqiydi va har biriga bazadan mos ekspertlarni topadi.',
    entry: 'Tender hujjati boʻyicha ekspert topish',
    profileTitle: 'Tenderingiz uchun ekspertlar',
    profileLead:
      'Taklif tayyorlayotgan tender hujjatini yuklang va undagi lavozimlarga bazadagi qaysi ekspertlar mos kelishini koʻring.',
    profileAll: 'Barcha qidiruvlaringiz',
    upload: {
      title: 'Tender hujjatini yuklash',
      file: 'Tender hujjati',
      hint: 'PDF, Word (.docx) yoki oddiy matn, {max} MB gacha. Hujjat faqat tashkilotingizga koʻrinadi.',
      submit: 'Yuklash va ekspert topish',
      preparing: 'Yuklashga tayyorlanmoqda…',
      uploading: 'Yuklanmoqda… {percent}%',
      completing: 'Fayl tekshirilmoqda…',
      opening: 'Qidiruv ochilmoqda…',
      problem: {
        missing: 'Avval faylni tanlang.',
        empty: 'Fayl boʻsh.',
        too_large: 'Fayl {max} MB dan katta.',
        unsupported_type: 'Faqat PDF, Word (.docx) va oddiy matn fayllari oʻqiladi.',
        transfer: 'Faylni yuborib boʻlmadi. Ulanishni tekshirib, qayta urinib koʻring.',
      },
    },
    list: {
      title: 'Qidiruvlaringiz',
      empty: 'Hali hujjat yuklanmagan.',
      positions: '{count, plural, other {# ta lavozim}}',
      uploaded: '{date} kuni yuklangan',
    },
    state: {
      uploading: 'Fayl kutilmoqda',
      processing: 'Matn ajratilmoqda',
      reading: 'Lavozimlar oʻqilmoqda',
      ready: 'Tayyor',
      failed: 'Xato',
    },
    progress: {
      title: 'Hujjat oʻqilmoqda',
      uploading:
        'Fayl hali yetib kelmadi. Agar yuklash paytida sahifani yopgan boʻlsangiz, hujjatni qayta yuklang.',
      processing: 'Fayldan matn ajratib olinmoqda.',
      reading: 'Lavozimlar oʻqilmoqda. Katta takliflar soʻrovi ikki-uch daqiqa oladi.',
      refresh: 'Sahifa oʻzi yangilanadi.',
    },
    failure: {
      title: 'Hujjatni oʻqib boʻlmadi',
      unsupported_document:
        'Bu fayldan matn oʻqib boʻlmadi. Skanerlangan PDF da matn qatlami yoʻq: matnli PDF yoki Word faylini yuklang.',
      document_rejected: 'Saqlangan fayl eʼlon qilingan faylga mos kelmadi. Uni qayta yuklang.',
      document_too_large: 'Fayl juda katta.',
      upload_incomplete: 'Yuklash tugallanmadi. Hujjatni qayta yuklang.',
      quota_exhausted:
        'Bu hujjatni oʻqish uchun tashkilotingizning oylik limitidan qolganidan koʻproq kerak. Limit keyingi oy boshida yangilanadi; qisqaroq hujjat, masalan faqat texnik topshiriq, kamroq talab qiladi.',
      service_unavailable: 'Oʻqish xizmati hozir ishlamayapti. Hujjatni keyinroq qayta yuklang.',
      other: 'Hujjatni oʻqishda xatolik yuz berdi. Uni qayta yuklang.',
      again: 'Boshqa hujjat yuklash',
    },
    result: {
      back: 'Barcha qidiruvlar',
      summary: '{count, plural, other {# ta lavozim topildi}}',
      withheld:
        '{count, plural, other {# ta lavozim koʻrsatilmadi: ularning matni hujjatda topilmadi.}}',
      none: 'Bu hujjatda lavozimlar topilmadi',
      noneBody:
        'Hujjatda kerakli ekspertlar roʻyxati boʻlmasligi mumkin: qiziqish bildirish soʻrovida u koʻpincha boʻlmaydi. Texnik topshiriq yoki takliflar soʻrovini yuklang.',
      disclaimer:
        'Bular bazadan tavsiyalar boʻlib, profilda koʻrsatilgan maʼlumot boʻyicha tartiblangan. Profilda yozilmagan fakt hech qachon ekspert zarariga hisoblanmaydi.',
    },
    position: {
      key: 'Asosiy ekspert',
      nonKey: 'Asosiy emas',
      leader: 'Jamoa rahbari',
      international: 'Xalqaro',
      national: 'Milliy',
      points: '{points} ball',
      personMonths: '{months} kishi-oy',
      count: '× {count}',
      requirements: 'Hujjat nimani talab qiladi',
      experience: 'Tajriba',
      generalYears: '{years, plural, other {# yil umumiy tajriba}}',
      specificYears: '{years, plural, other {# yil soha boʻyicha tajriba}}',
      similar: '{count, plural, other {# ta oʻxshash topshiriq}}',
      similarEach:
        '{count, plural, other {# ta oʻxshash topshiriq}}, har biri kamida {years, plural, other {# yil}}',
      education: 'Maʼlumoti',
      specificExperience: 'Maxsus tajriba',
      languages: 'Tillar',
      qualifications: 'Malaka',
      quote: 'Manba matni',
      matches: 'Eng mos ekspertlar',
      seat: '«{seat}» toifasida qidirildi',
      candidates: '{count, plural, other {# ta ekspert koʻrib chiqildi}}',
      browse: 'Toifani ochish',
      noSeat: 'Bazada bu lavozim uchun hali toifa yoʻq, shuning uchun ekspert tavsiya qilinmadi.',
      noMatches: 'Bu toifada hali ekspert yoʻq.',
    },
    match: {
      score: 'Moslik {score}%',
      unconfirmed: 'Faqat toifa boʻyicha',
      unconfirmedHint: 'Profilda bu lavozim talablarini tekshirish uchun maʼlumot yoʻq.',
      factor: {
        seat: 'Toifa',
        title: 'Rol',
        experience: 'Tajriba',
        education: 'Maʼlumoti',
        languages: 'Tillar',
      },
      outcome: {
        met: '{factor}: mos',
        unmet: '{factor}: mos emas',
        unknown: '{factor}: koʻrsatilmagan',
      },
      years: '{count, plural, other {# yil}}',
    },
  },
} as const satisfies LocaleMessages<typeof expertSearchEn>;
