import type { LocaleMessages } from '../../types.js';
import type { tenderRadarGuideEn } from './radar-guide.en.js';

export const tenderRadarGuideUz = {
  radarGuide: {
    whatToDo: 'Nima qilish kerak',
    ask: 'Buyurtmachidan soʻrang: {question}',
    why: 'Nega «{level}»',
    rule: {
      title: 'Bank qoidasi: {paragraph}',
      open: 'Qoidalarni ochish (PDF)',
      olderEdition:
        'Bu eʼlon Qoidalarning {edition}-tahririni keltiradi: undagi band raqamlari bulardan farq qilishi mumkin.',
    },
    action: {
      submission_period:
        'EOI ni darhol boshlang, vaqt yetmasa, muddatni uzaytirishni yozma soʻrang.',
      deadline_text:
        'Buyurtmachi qaysi sana amal qilishini yozma tasdiqlamaguncha, oldingi sanaga moʻljal qiling.',
      reference_text: 'Buyurtmachi yozma tasdiqlamaguncha eʼlon matniga tayaning.',
      contact_email_text: 'Buyurtmachi yozma tasdiqlamaguncha eʼlon matniga tayaning.',
      webmail_contact:
        'Manzilni tashkilotdan telefon orqali tasdiqlang; rasmiy hujjatlarda boʻlmagan manzilga hech qachon taklif yoki toʻlov yubormang.',
      amendment:
        'Oʻzgartirishni toʻliq oʻqing: muddat, talablar yoki texnik topshiriq oʻzgargan boʻlishi mumkin.',
      retender:
        'Oldingi bosqich nega muvaffaqiyatsiz boʻlganini uning eʼlonlaridan bilib oling: javob kelmagan, bekor qilingan yoki shikoyat boʻlgan.',
      restrictive_criteria: 'Bu talabni muddatdan oldin tushuntirish soʻrovida koʻtaring.',
      single_bid:
        'Xulosa qilishdan oldin gʻolib eʼlonini oʻqing: baʼzilarida faqat gʻolib yoziladi.',
      mass_rejection: 'Har bir shakl, kafolat va CV ni hujjatlarda soʻralganidek aniq tayyorlang.',
      mass_rejection_share:
        'Har bir shakl, kafolat va CV ni hujjatlarda soʻralganidek aniq tayyorlang.',
      sanctioned_participant:
        'Bir xil nom boshqa firma boʻlishi mumkin: harakat qilishdan oldin davlat, manzil va roʻyxatdan oʻtish raqamini solishtiring.',
      sanctioned_participants:
        'Bir xil nom boshqa firma boʻlishi mumkin: harakat qilishdan oldin davlat, manzil va roʻyxatdan oʻtish raqamini solishtiring.',
      supplier_concentration:
        'Qaror qilishdan oldin buyurtmachining oldingi tenderlarida kimlar qatnashganini koʻring.',
      short_submission_share:
        'Hujjatlaringizni tayyor tuting: bu buyurtmachi koʻpincha kam vaqt beradi.',
      award_anomalies: 'Buyurtmachi bu tenderni ham xuddi shunday olib borishini kuting.',
      isr_rating:
        'Bank nazorati kuchayishi va tasdiqlar sekinlashishini kuting, toʻlov shartlarini tekshiring.',
      disbursement_lag:
        'Shoshilinch yetkazib berish, hajm qisqarishi yoki bekor qilinishini kuting, toʻlov shartlaringizni himoyalang.',
      closing_extension:
        'Shartnomangiz loyihaning hozirgi yopilish sanasidan oldin tugashini tekshiring.',
      idle_financing: 'Shartnomangiz qaysi moliyalashtirish liniyasidan toʻlanishini aniqlang.',
      team_lead_change:
        'Jadvalingizda yangi ustuvorliklar yoki sekinroq «no-objection» uchun vaqt qoldiring.',
      inspection_panel:
        'Ishni oʻqing: u taʼsirlangan aholi va ishingiz rioya qilishi kerak boʻlgan himoya talablariga tegishli boʻlishi mumkin.',
    },
    manual: {
      title: 'Radar nimani tekshirmaydi',
      lead: 'Taklif berishdan oldin bularni qoʻlda tekshiring.',
      items: {
        amendments: {
          name: 'Shartnomaga oʻzgartirishlar',
          how: 'Bank ularni maʼlumot sifatida eʼlon qilmaydi. Tushuntirish soʻrovida soʻrang va loyiha hujjatlari orasidagi audit hisobotlarini oʻqing.',
        },
        links: {
          name: 'Manzil va telefon bogʻliqligi',
          how: 'Gʻolib eʼlonlaridagi ishtirokchilar, tashkilot xodimlari va uning maslahatchilari manzil va telefonlarini milliy kompaniyalar reyestrlari bilan solishtiring.',
        },
        owners: {
          name: 'Benefitsiar egalar va siyosiy taʼsirga ega shaxslar',
          how: 'Gʻolib eʼlonida gʻolibning egalari koʻrsatilgan boʻlsa, ularni siyosiy taʼsirga ega shaxslarning milliy roʻyxatlari va matbuot bilan tekshiring.',
        },
        media: {
          name: 'Salbiy xabarlar',
          how: 'Tashkilot, uning rahbari va odatda yutadigan firmalarni mahalliy yangiliklar va OCCRP da qidiring.',
        },
        banks: {
          name: 'ADB va EBRD chetlatish roʻyxatlari',
          how: 'Radar oʻqiydigan roʻyxatlarda (IDB va Jahon bankining oʻz roʻyxati) ularning faqat oʻzaro chetlatishlari bor. Gʻoliblar va hamkorlaringizni ADB sanksiyalar roʻyxati va EBRD ning ishtirokka yaroqsizlar sahifasida qidiring.',
        },
        step: {
          name: 'Xarid rejasi va STEP',
          how: 'STEP ochiq emas. Soʻnggi xarid rejasi loyiha hujjatlari orasida.',
        },
      },
    },
    sources: {
      panelAsOf: 'Tekshiruv paneli reyestri sanasi: {date}',
      sanctionsAsOf:
        'Chetlatilganlar roʻyxatlari (IDB va Jahon banki) sanasi: {date}, eskirogʻiniki',
      stale: '{source}: eskirgan, {days} kundan eski',
    },
    project: {
      checked:
        '{count, plural, =0 {Bu loyihaning eʼlonlari amaldagi qoidalar boʻyicha hali tekshirilmagan.} other {# ta eʼlon tekshirildi:}}',
      quiet: '{count, plural, other {# tasida signal yoʻq}}',
      high: 'Yuqori deb belgilangan:',
      allHigh: '{count, plural, other {roʻyxatda hammasi (#)}}',
    },
  },
} satisfies LocaleMessages<typeof tenderRadarGuideEn>;
