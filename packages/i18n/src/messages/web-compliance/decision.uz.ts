import type { LocaleMessages } from '../../types.js';
import { decisionRadarUz } from './decision-radar.uz.js';
import type { complianceDecisionEn } from './decision.en.js';

export const complianceDecisionUz = {
  decision: {
    title: 'Ishtirok boʻyicha qaror',
    recommendation: 'Tavsiya',
    advice: {
      submit:
        'Oʻqiy olgan barcha toʻsiq va minimal mezonlar bajarilgan. Topshirishdan oldin har birining dalilini tekshiring.',
      complete_profile:
        'Ayrim toʻsiq yoki minimal mezonlar ochiq, chunki profilingizda maʼlumot yetishmaydi. Aniq javob olish uchun profilni toʻldiring.',
      clarify:
        'Ochiq qolgan savollar profilingizga emas, tender matniga bogʻliq. Muddat tugashidan oldin buyurtmachiga aniqlik kiritish soʻrovini yuboring.',
      consider_jv:
        'Yolgʻiz oʻzingiz minimal mezonni bajarmaysiz. Uni qoplaydigan hamkor bilan birga saralashdan oʻtishingiz mumkin; tender qoʻshma korxonani qanday baholashini tekshiring.',
      do_not_submit:
        'Toʻsiq mezoni firmangizni chetlatadi yoki minimal mezon bajarilmagan va tender qoʻshma korxonaga ruxsat bermaydi.',
      closed: 'Topshirish muddati oʻtgan; bu tenderga endi javob berib boʻlmaydi.',
    },
    minimumLine: 'Minimal mezonlar: {total} tadan {satisfied} tasi bajarilgan',
    gates: {
      title: 'Toʻsiqlar',
      none: 'Bu tenderga hech qanday tizim tekshiruvi qoʻllanmaydi.',
    },
    gateReason: {
      open: 'Qabul {detail} gacha ochiq.',
      closed: 'Topshirish muddati {detail} kuni tugagan.',
      no_deadline: 'Eʼlonda topshirish muddati koʻrsatilmagan; sanani tender matnidan tekshiring.',
      member_country: 'Davlat ({detail}) bank aʼzosi, shu sababli firmangiz ishtirok eta oladi.',
      open_to_all:
        'Bank chetlatilmagan har qanday davlat firmalarini qabul qiladi; davlat ({detail}) chetlatilmagan.',
      country_not_listed:
        'Davlat ({detail}) bu bank uchun mos ekanini tasdiqlay olmadik; eʼlondagi muvofiqlik bandini tekshiring.',
      country_missing: 'Profilingizda firma roʻyxatdan oʻtgan davlat koʻrsatilmagan; uni qoʻshing.',
      country_unverified:
        'Davlat ({detail}) mos keladi, lekin profilingizda buni tasdiqlovchi roʻyxatdan oʻtish guvohnomasi hali yoʻq.',
      bank_unknown:
        'Bu bank uchun muvofiqlik qoidasi bizda yoʻq; eʼlondagi muvofiqlik bandini tekshiring.',
      registered: '{detail}: firmangiz roʻyxatdan oʻtgan.',
      registration_unverified:
        '{detail}: hisobingiz faol deb belgilangan, lekin uni roʻyxat raqami ham, hujjat ham tasdiqlamaydi.',
      registration_stale:
        '{detail}: roʻyxatdan oʻtish bir oydan koʻproq vaqt oldin tekshirilgan; hali faolligini tasdiqlang.',
      registration_lapsed:
        '{detail}: roʻyxatdan oʻtish muddati tugagan; uni topshirish muddatigacha yangilang.',
      not_registered:
        '{detail}: profilingizda hisob yoʻq; topshirish muddatigacha roʻyxatdan oʻtishingiz mumkin.',
      language_held: 'Firmangiz ariza tillaridan birida ishlaydi ({detail}).',
      language_not_held:
        'EOI shu tillardan birida yozilishi kerak ({detail}), ishchi tillaringiz orasida esa ular yoʻq.',
      languages_missing:
        'EOI shu tillardan birida yozilishi kerak ({detail}); profilingizga ishchi tillaringizni qoʻshing.',
      declared_clear:
        'Firmangizni hech bir taraqqiyot banki ishtirokdan chetlatmaganini bildirgansiz.',
      screened_clear:
        'Firmangiz ishtirokdan chetlatilmaganini bildirgansiz, haftalik sanksiya roʻyxatlari tekshiruvi ham oʻxshash nom topmadi.',
      possible_sanction_match:
        'Chetlatilganlar roʻyxatidagi nom firmangiz nomlaridan biriga yaqin. Bu xulosa emas, faqat ehtimoliy moslik: uni inson koʻrib chiqishi kerak.',
      declared_debarred:
        'Firmangiz ishtirokdan chetlatilganini bildirgansiz — bu uni istisno qiladi.',
      not_declared:
        'Firmangiz ishtirokdan chetlatilgan yoki chetlatilmaganini bildirmagansiz; profilingizda javob bering.',
      jv_rule_clear: 'Qoʻshma korxonaga ruxsat bor. Baholash: {detail}.',
      jv_rule_unclear:
        'Qoʻshma korxonaga ruxsat bor, lekin tender uning tajribasi qanday hisoblanishini aniq aytmagan; buyurtmachidan soʻrang.',
      jv_not_allowed:
        'Tender qoʻshma korxonaga ruxsat bermaydi: firmangiz saralashdan yolgʻiz oʻtishi kerak.',
      bidder_kind_matches: 'Tanlov sizning turdagi ishtirokchilar uchun ochiq.',
      individuals_only:
        'Bu individual konsultantlar tanlovi: firma EOI topshira olmaydi. Firmangiz eksperti oʻz nomidan ariza berishi mumkin.',
      firms_only:
        'Bu tanlov konsalting firmalari uchun: individual konsultant faqat firma jamoasidagi ekspert sifatida qatnasha oladi.',
    },
    coverage: {
      title: 'Mezonlar qamrovi',
      tier: {
        gate: 'Toʻsiq mezonlari',
        minimum: 'Minimal mezonlar',
        graded: 'Ball beriladigan mezonlar',
      },
      met: '{total} tadan {satisfied} tasi bajarilgan',
      breakdown: 'bajarilmagan: {failed} · ochiq: {unknown}',
      none: 'oʻqilmagan',
    },
    lists: {
      gaps: 'Boʻshliqlar',
      gapsLead: 'Hozirgi holatda sizni nima chetlatadi.',
      needsEvidence: 'Dalil qoʻshing',
      needsEvidenceLead: 'Faqat soʻzingiz bilan bajarilgan: hujjat masalani hal qiladi.',
      needsClarification: 'Buyurtmachidan soʻrang',
      needsClarificationLead:
        'Tender matni bularni ochiq qoldirgan: muddat tugashidan oldin aniqlik kiritishni soʻrang.',
      unlisted: 'Bu sahifada koʻrsatilmagan: {count}',
    },
    rules: {
      title: 'Tender qoidalari',
      selectionMethod: 'Tanlash usuli',
      submissionLanguages: 'Ariza tillari',
      jvAllowed: 'Qoʻshma korxonaga ruxsat',
      jvEvaluation: 'Qoʻshma korxona qanday baholanadi',
      subconsultantExperienceCounted: 'Subkonsultantlar tajribasi hisobga olinadi',
      oneEoiPerFirm: 'Bir firmadan bitta EOI',
      keyExpertsEvaluatedAtShortlist: 'Asosiy ekspertlar qisqa roʻyxat bosqichida baholanadi',
      yes: 'Ha',
      no: 'Yoʻq',
      ambiguity: 'Tender noaniq qoldirgan',
      showQuotes: 'Tender matnini koʻrsatish ({count})',
      hideQuotes: 'Tender matnini yashirish',
    },
    radar: decisionRadarUz,
    disclaimer:
      'Faqat maʼlumot uchun: REOI matni bilan solishtirib tekshiring. Ariza uchun javobgarlik firmangizda. Gʻalaba ehtimoli koʻrsatilmaydi: qisqa roʻyxat profillari bizga nomaʼlum boʻlgan firmalarni solishtiradi.',
  },
} as const satisfies LocaleMessages<typeof complianceDecisionEn>;
