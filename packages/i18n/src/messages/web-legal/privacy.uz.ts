import type { LocaleMessages } from '../../types.js';
import type { legalPrivacyEn } from './privacy.en.js';

export const legalPrivacyUz = {
  privacy: {
    metaTitle: 'Maxfiylik siyosati',
    metaDescription:
      'Pintell qanday shaxsiy maʼlumotlarni, nima uchun qayta ishlaydi va sizda qanday tanlov imkoniyatlari bor.',
    title: 'Maxfiylik siyosati',
    intro:
      'Ushbu siyosat Pintell qanday shaxsiy maʼlumotlarni, nima maqsadda qayta ishlashini va sizda qanday tanlov imkoniyatlari borligini tushuntiradi.',
    collectedTitle: 'Nimalarni yigʻamiz',
    collectedBody:
      'Kirish xizmati provayderimiz tomonidan saqlanadigan hisob maʼlumotlari (ismingiz va e-pochta manzilingiz yoki telefon raqamingiz); siz kiritgan tashkilot maʼlumotlari (nomi, turi, mamlakati va kompaniya profili); siz yuklagan hujjatlar; hamda faqat roziligingiz bilan sahifa koʻrishlari statistikasi.',
    publicTitle: 'Ochiq eʼlonlardagi maʼlumotlar',
    publicBody:
      'Tender eʼlonlarida xarid masʼullari va bank xodimlarining ismlari hamda ish kontaktlari keltiriladi; ularni banklar va buyurtmachilarning oʻzlari eʼlon qiladi. Biz ularni faqat tegishli eʼlon yoki loyiha bilan birga koʻrsatamiz, faqat kasbiy maʼlumotlarni saqlaymiz va asosli soʻrov boʻyicha yozuvni olib tashlaymiz.',
    vendorTitle: 'Kompaniya maʼlumotlari va rozilik',
    vendorBody:
      'Kompaniya maʼlumotlari tashkilotni sozlashda bergan tasdigʻingiz, yaʼni ularni bizga taqdim etishga haqli ekanligingiz asosida qayta ishlanadi. Ular muvofiqlikni tekshirish va arizalarni tayyorlash uchun ishlatiladi hamda faqat tashkilotingiz aʼzolari va tashkilotlarni koʻrib chiquvchi operatorlarga koʻrinadi.',
    processorsTitle: 'Xizmat koʻrsatuvchilar',
    processorsBody:
      'Kirish uchun Clerk, xatolar haqidagi hisobotlar uchun Sentry va faqat roziligingiz bilan foydalanish statistikasi uchun PostHog xizmatlaridan foydalanamiz. Ularning har biri maʼlumotlarni bizning nomimizdan oʻz shartlari asosida qayta ishlaydi.',
    cookiesTitle: 'Cookie fayllari',
    cookiesBody:
      'Zarur cookie fayllari tizimda qolishingizni taʼminlaydi va tilingizni eslab qoladi. Statistika cookie fayllari faqat ruxsat berganingizdan soʻng oʻrnatiladi va brauzeringiz Do Not Track signalini yuborganda hech qachon oʻrnatilmaydi.',
    retentionTitle: 'Maʼlumotlar qancha saqlanadi',
    retentionBody:
      'Hisob va tashkilot maʼlumotlari tashkilotingiz Pintelldan foydalanayotgan davrda saqlanadi va shundan soʻng soʻrovingiz boʻyicha oʻchiriladi, qonun saqlashni talab qiladigan yozuvlar bundan mustasno.',
    rightsTitle: 'Sizning huquqlaringiz',
    rightsBody:
      'Maʼlumotlaringiz nusxasini, ularni tuzatish yoki oʻchirishni soʻrashingiz va roziligingizni istalgan vaqtda qaytarib olishingiz mumkin.',
    contactBody: 'Maxfiylik boʻyicha soʻrov va savollar: {email}',
    preferenceTitle: 'Foydalanish statistikasi',
    preferenceGranted: 'Ushbu qurilmada foydalanish statistikasiga ruxsat berilgan.',
    preferenceDenied: 'Ushbu qurilmada foydalanish statistikasi oʻchirilgan.',
    preferenceUnset:
      'Siz hali tanlov qilmagansiz; ruxsat bermaguningizcha statistika oʻchiq turadi.',
    preferenceUnavailable: 'Bu saytda foydalanish statistikasi yigʻilmaydi.',
    preferenceDnt:
      'Brauzeringiz saytlardan kuzatmaslikni soʻraydi, shuning uchun statistika oʻchiq.',
    allow: 'Statistikaga ruxsat berish',
    deny: 'Statistikani oʻchirish',
  },
} as const satisfies LocaleMessages<typeof legalPrivacyEn>;
