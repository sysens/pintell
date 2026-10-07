import type { LocaleMessages } from '../../types.js';
import type { complianceJvEn } from './jv.en.js';

export const complianceJvUz = {
  similarity: {
    title: 'Oʻxshash ish',
    lead: '{count, plural, other {# ta mezon}} faqat loyihalaringiz tender soʻragan oʻxshash ish ekanini kimdir baholashi kerakligi sababli ochiq qolmoqda.',
    how: 'AI har bir mezonni profilingizdagi loyihalar bilan solishtiradi va qaysi loyihaga tayanganini koʻrsatadi. “Oʻxshash emas” degan javob hech qachon firmangizga qarshi hisoblanmaydi: mezon shunchaki ochiq qoladi va uni oʻzingiz baholaysiz.',
    action: 'Oʻxshash ishni AI bilan tekshirish',
    pending: 'Soʻrov yuborilmoqda…',
    queued:
      '{count, plural, other {# ta mezon}} tekshirilmoqda… Javoblar bir daqiqa ichida chiqadi; sahifa oʻzi yangilanadi.',
    nothingToJudge:
      'Yangi tekshiradigan narsa yoʻq: mos kelishi mumkin boʻlgan barcha loyihalar bu mezonlar boʻyicha allaqachon baholangan.',
    limitReached: 'Bugungi AI oʻxshashlik tekshiruvlari tugadi. Ertaga qayta urinib koʻring.',
    remaining:
      'Bugun AI tekshiruvi uchun {remaining, plural, =0 {mezon qolmadi} other {# ta mezon qoldi}}.',
  },
  jv: {
    title: 'Hamkor bilan ishtirok',
    lead: 'Tender profilingizdagi hamkorlardan biri bilan uch xil oʻqiladi: yolgʻiz, aʼzolar tajribasi qoʻshib hisoblanganda va har bir aʼzo alohida baholanganda.',
    partner: 'Hamkor',
    run: 'Simulyatsiyani boshlash',
    running: 'Hisoblanmoqda…',
    scenario: {
      alone: 'Faqat firmangiz',
      combined: 'Hamkor bilan, birgalikda',
      each_member: 'Hamkor bilan, har bir aʼzo alohida',
    },
    scenarioLead: {
      alone: 'Qaror kartasi oʻqiganidek, oʻz profilingiz.',
      combined:
        'Agar tender aʼzolarning tajribasi va moliyaviy koʻrsatkichlarini qoʻshib hisoblasa.',
      each_member: 'Agar har bir aʼzo har bir chegarani oʻzi bajarishi kerak boʻlsa.',
    },
    applies: 'Qoʻllanadi',
    notAllowed: 'Ruxsat etilmagan',
    minimum: 'Minimal mezonlar',
    gateCriteria: 'Toʻsiq mezonlari',
    met: '{total} tadan {satisfied} tasi bajarilgan',
    breakdown: 'Bajarilmagan: {failed} · ochiq: {unknown}',
    noneRead: 'topilmadi',
    outcome: {
      applies:
        'Tender qoʻshma korxona qanday baholanishini koʻrsatgan, shuning uchun ajratib koʻrsatilgan variant qoʻllanadi.',
      pending_clarification:
        'Tender qoʻshma korxonaga ruxsat beradi, lekin chegaralar har bir aʼzoga alohida yoki aʼzolarga birgalikda qoʻllanishini aytmaydi. Muddat tugashidan oldin buyurtmachidan soʻrang; soʻrov xati quyida tayyorlangan.',
      not_allowed:
        'Tender qoʻshma korxonaga ruxsat bermaydi: hamkor nima bersa ham, firmangiz saralashdan yolgʻiz oʻtishi kerak.',
    },
    differences: 'Variantga qarab oʻzgaradigan mezonlar ({count})',
    noDifferences: 'Uchala variantda ham har bir mezon bir xil natija beradi.',
    criterion: 'Mezon',
    unnamed: 'Bu sahifada koʻrsatilmagan mezon',
    letter: {
      title: 'Aniqlik kiritish soʻrovi',
      lead: 'Buyurtmachining aloqa shaxsiga xatga nusxalashga tayyor. Yuborishdan oldin uni oʻqib chiqing va firmangiz maʼlumotlarini qoʻshing.',
      subject: 'Aniqlik kiritish soʻrovi: {title}',
      reference: 'Raqam: {reference}',
      body: 'Hurmatli janoblar,\n\nYuqoridagi topshiriq boʻyicha hamkor firma bilan qoʻshma korxona sifatida qiziqish bildirishni koʻrib chiqmoqdamiz. Eʼlon qoʻshma korxonaga ruxsat beradi, lekin malaka mezonlari unga qanday qoʻllanishini koʻrsatmaydi.\n\nMalaka chegaralari (masalan, minimal yillik aylanma, oʻxshash topshiriqlar soni va qiymati) qoʻshma korxonaning har bir aʼzosi tomonidan alohida bajarilishi kerakmi yoki aʼzolar birgalikda baholanadimi, tasdiqlab berishingizni soʻraymiz.\n\nJavobingiz uchun oldindan rahmat.\n\nHurmat bilan,',
      copy: 'Xatni nusxalash',
      copied: 'Xat nusxalandi.',
      copyFailed: 'Xatni nusxalab boʻlmadi; matnni belgilab, oʻzingiz nusxalang.',
    },
    disclaimer:
      'Bu kelishuv emas, simulyatsiya: hamkor haqidagi maʼlumotlar profilingizga kiritganlaringiz, qoʻshma korxona qanday baholanishini esa tenderning oʻz qoidalari belgilaydi.',
  },
} as const satisfies LocaleMessages<typeof complianceJvEn>;
