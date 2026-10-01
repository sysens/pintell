import type { LocaleMessages } from '../../types.js';
import type { legalTermsEn } from './terms.en.js';

export const legalTermsUz = {
  terms: {
    metaTitle: 'Foydalanish shartlari',
    metaDescription: 'Pintelldan foydalanishda amal qiladigan shartlar.',
    title: 'Foydalanish shartlari',
    intro:
      'Ushbu shartlar Pintelldan foydalanadigan har bir kishiga, tizimga kirgan yoki kirmaganidan qatʼi nazar, taalluqli. Hisob yaratish orqali siz ularni oʻzingiz va, agar tashkilot sozlasangiz, tashkilotingiz nomidan qabul qilasiz.',
    serviceTitle: 'Xizmat',
    serviceBody:
      'Pintell xalqaro taraqqiyot banklari va ularning qarz oluvchilari eʼlon qiladigan ochiq xarid eʼlonlarini yigʻadi, tartibga soladi va yetkazib beruvchiga tenderda qatnashish-qatnashmaslik hamda qanday qatnashishni hal qilishga yordam beradigan vositalarni taqdim etadi. Pintell arizalar topshirmaydi, hujjatlarni imzolamaydi va bank yoki buyurtmachining xarid tizimida hech kim nomidan harakat qilmaydi.',
    accountsTitle: 'Hisoblar va tashkilotlar',
    accountsBody:
      'Aʼzolar boʻlimlari uchun hisob va operator tasdiqlagan tashkilot kerak. Operator tashkilotni rad etishi yoki uning faoliyatini toʻxtatishi mumkin, masalan, maʼlumotlarini tekshirib boʻlmaganda. Tashkilotingizga taklif qilgan odamlaringiz va kirish maʼlumotlaringiz xavfsizligi uchun siz javobgarsiz.',
    accuracyTitle: 'Maʼlumotlarning aniqligi',
    accuracyBody:
      'Eʼlonlar nashr etuvchilardan olinadi va manbada oʻzgarishi yoki bekor qilinishi mumkin. Talablar, muvofiqlik natijalari, kontaktlar va qisqacha mazmunlar avtomatik tayyorlanadi va har biri oʻz manbasi bilan koʻrsatiladi. Ular eʼlonni oʻzingiz oʻqishingizga yordam beradi, lekin buyurtmachining qarori hisoblanmaydi. Ariza berishdan oldin tafsilotlarni, ayniqsa muddatlarni, manbada tekshiring.',
    useTitle: 'Ruxsat etilgan foydalanish',
    useBody:
      'Xizmatni ommaviy nusxalamang, uning mazmunini qayta sotmang, boshqa tashkilot maʼlumotlariga kirishga urinmang va kontaktlardan ular tegishli boʻlgan xariddan boshqa maqsadda foydalanmang.',
    contentTitle: 'Sizning maʼlumotlaringiz',
    contentBody:
      'Siz kiritgan hujjatlar va kompaniya maʼlumotlari sizga tegishli boʻlib qoladi. Biz ularni faqat tashkilotingizga xizmat koʻrsatish uchun qayta ishlaymiz va hech qachon boshqa tashkilotlarga koʻrsatmaymiz.',
    liabilityTitle: 'Javobgarlik',
    liabilityBody:
      'Xizmat mavjud holicha taqdim etiladi. Qonun ruxsat bergan darajada Pintell yutqazilgan tender, oʻtkazib yuborilgan muddat yoki xizmatda koʻrsatilgan maʼlumotlar asosida qabul qilingan qaror uchun javobgar emas.',
    changesTitle: 'Shartlardagi oʻzgarishlar',
    changesBody:
      'Biz ushbu shartlarni yangilashimiz mumkin. Muhim oʻzgarishlar kuchga kirishidan oldin xizmatda eʼlon qilinadi.',
  },
} as const satisfies LocaleMessages<typeof legalTermsEn>;
