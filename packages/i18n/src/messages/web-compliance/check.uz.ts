import type { LocaleMessages } from '../../types.js';
import type { complianceCheckEn } from './check.en.js';

export const complianceCheckUz = {
  status: {
    unrated: {
      title: 'Talablar hali oʻqilmagan',
      body: 'Bu tenderdan hali hech narsa ajratib olinmagan, shu sababli xulosa berilmaydi. Quyida tender hujjatlarini qoʻshing — ular oʻqiladi.',
    },
    blocked: {
      title: 'Majburiy talab bajarilmagan',
      body: '{count, plural, other {Hozirgi holatda # ta majburiy talab bu arizani istisno qiladi.}}',
    },
    incomplete: {
      title: 'Muvofiqlik hali aniqlanmagan',
      body: '{count, plural, other {# ta talab uchun sizdan maʼlumot kerak.}}',
    },
    eligible: {
      title: 'Oʻqiy olgan barcha talablarga javob berasiz',
      body: 'Ariza berishdan oldin har bir talabning dalilini tekshiring: faqat tasdiqlangan iqtiboslar koʻrsatiladi.',
    },
    counts:
      '{satisfied} ta bajarilgan · {failed} ta bajarilmagan · {unknown} ta aniqlanmagan · jami {total} ta',
    notCounted:
      'Hisobga olinmaydi: sizga taalluqli emas — {notApplicable} ta · tekshiruvni kutmoqda — {awaitingReview} ta',
    selfDeclared:
      '{count, plural, other {Bu natija profilingizga emas, oʻzingiz bergan # ta javobga tayanadi: ariza berishda ularni tasdiqlashingizga toʻgʻri keladi.}}',
    conflicts: '{count, plural, other {# ta javobingiz profilingizga zid; profil hal qiladi.}}',
  },
  sections: {
    notice: 'Eʼlondan',
    tor: 'Texnik topshiriqdan',
    noTor:
      'Bu yerdagi tekshiruv faqat EOIni qamrab oladi: texnik topshiriq odatda faqat qisqa roʻyxatdagi firmalarga beriladi yoki EOIning oʻzi yetarli boʻladi. Uni aloqa shaxsidan soʻrashingiz mumkin.',
    torFromForm:
      'Texnik topshiriq bankning oʻz eʼlon sahifasidagi «Terms of Reference» boʻlimidan oʻqildi; uning mazmuni «Ish hajmi» blokida.',
  },
  hardGate: {
    label: 'Majburiy talablar',
    pass: 'barchasi bajarilgan',
    fail: 'kamida bittasi bajarilmagan',
    unknown: 'hali aniqlanmagan — majburiy talablardan biri ochiq qolmoqda',
  },
  readiness: {
    title: 'Arizaga tayyorlik',
    saving: 'Yangilanmoqda…',
    established: 'Aniqlangan',
    reachable: 'Erishish mumkin',
    valueText: '{established} aniqlangan, {reachable} gacha erishish mumkin',
    legend: {
      earned: 'Bajarilgan',
      open: 'Hali ochiq',
      lost: 'Allaqachon yoʻqotilgan',
    },
    note: {
      blocked:
        'Majburiy talab bajarilmagan, shu sababli qolgan qismi qanchalik aniqlangan boʻlmasin, ariza istisno qilinadi.',
      open: 'Farqni yopish uchun ochiq talablarga javob bering yoki profilingizni toʻldiring.',
      settled:
        'Har bir talab boʻyicha xulosa bor; javob berish bilan boshqa hech narsa qoʻshilmaydi.',
    },
    byImportance: '{share} ({count, plural, other {# ta talab}})',
  },
  match: {
    title: 'Moslik darajasi',
    coverage: 'Vaznning {share} qismi boʻyicha oʻlchangan',
    lowCoverage: 'Taxminiy: bahoning katta qismini hali oʻlchab boʻlmadi.',
    notMeasured: 'oʻlchanmagan',
    reasons: 'Sabablar',
    detail: {
      contracts: 'Oʻxshash shartnomalar: {count} (kutilgan: {target})',
      years: 'Tajriba yillari: {years} (kutilgan: {target})',
      turnover: 'Aylanmaning shartnoma qiymatiga nisbati: {ratio}× (kutilgan: {target}×)',
      currency: 'Aylanmangiz {from} da, tender {to} da',
      country: 'Mamlakat: {country}',
      region: 'Mintaqa: {region}',
      category: 'Toifa: {category}',
    },
  },
  summary: {
    title: 'Tender qisqacha mazmuni',
    notReady: 'Qisqacha mazmun hali tayyor emas ({state}).',
    scope: 'Ish hajmi',
    criteria: 'Baholash mezonlari',
    noCriteria: 'Tenderda biz oʻqiy oladigan baholash mezonlari keltirilmagan.',
    noWeight: 'vazni koʻrsatilmagan',
    weight: '{weight}%',
    documents: 'Arizaga ilova qilinishi shart boʻlgan hujjatlar',
    noDocuments: 'Tenderdan talab qilinadigan hujjatlar oʻqilmadi.',
    confidence: 'Ajratib olish ishonchliligi: {share}',
    needsReview:
      'Ishonchlilik past: operator bu natijani tekshiradi. Unga tayanishdan oldin manba bilan solishtiring.',
  },
  evidence: {
    fromDocument: 'Tender hujjatidan',
    fromNotice: 'Eʼlon matnidan',
    show: 'Manbada koʻrsatish',
    showing: 'Manbada koʻrsatilmoqda',
  },
  declare: {
    question: 'Sizning javobingiz',
    yes: 'Javob beramiz',
    no: 'Javob bermaymiz',
    unset: 'Javob berilmagan',
    saving: 'Saqlanmoqda…',
    decidedByAnswer: 'Xulosa sizning javobingizga asoslanadi.',
    settledByProfile: 'Profilingiz asosida hal qilingan; javob kerak emas.',
    agrees: 'Javobingiz profilingizga mos keladi.',
    conflict:
      'Javobingiz profilingizga zid: profil boʻyicha natija — “{verdict}”. Profil hal qiladi: uni tuzating yoki javobni qaytarib oling.',
    withdraw: 'Javobni qaytarib olish',
  },
  missing: {
    lead: 'Profilingizga qoʻshing:',
    scalar: '{name}',
    scalarUnit: '{name} ({unit})',
    collection: 'Sizning {name}',
    recordField: '{name}: “{field}” maydoni',
    evidenceScalar: '«{name}»ni tasdiqlovchi hujjat',
    evidenceRecords:
      '{count, plural, other {Mos # ta yozuv uchun shartnoma yoki bajarilganlik dalolatnomasi}} — «{name}» boʻlimida',
    entity: {
      contracts: 'loyihalar',
      turnover: 'yillik aylanma',
      registrations: 'roʻyxatdan oʻtishlar',
      staff: 'xodimlar soni',
      experts: 'kalit ekspertlar',
      certificates: 'sertifikatlar',
      equipment: 'uskunalar',
      conflict_sources: 'ehtimoliy manfaatlar toʻqnashuvi',
    },
  },
  requirement: {
    mandatory: 'Majburiy',
    private: 'Siz yuklagan hujjatdan',
    engineVerdict: 'Faqat profilingiz boʻyicha: {verdict}',
    selfDeclared: 'Sizning javobingiz',
    conflict: 'Profilga zid',
    awaitingReview:
      'Operator tekshiruvini kutmoqda: bu yerda koʻrsatiladi, lekin xulosa va bahoda hisobga olinmaydi.',
    notApplicable: 'Hisobga olinmaydi: {reason}.',
    scanConfirmed: 'Skandan: sahifa ikkinchi marta oʻqilganda ham shu matn chiqdi.',
    scanDiffers:
      'Skandan: sahifa ikkinchi marta oʻqilganda bu joyda boshqa soʻzlar chiqdi. Tayanishdan oldin bu parchani skan bilan solishtiring.',
    scanUnchecked: 'Skandan: sahifani ikkinchi marta oʻqish bilan tekshirilmagan.',
  },
  requirements: {
    title: 'Talablar ({count})',
    saveFailed: 'Javobingiz saqlanmadi: {reason}',
    excluded:
      'Chiqarib tashlangan: iqtibosi manbadan topilmagan {notFound} ta, raqamlari iqtibosdan farq qiladigan {valueMismatch} ta, eskirgan {superseded} ta, tekshiruvda rad etilgan {rejected} ta.',
  },
  empty: {
    title: 'Tekshiriladigan talablar yoʻq',
    body: 'Tekshiruv bu tenderning eʼloni va hujjatlaridan talab topmadi. Texnik topshiriq sizda boʻlsa, uni qoʻshing — u ham oʻqiladi.',
  },
  analysis: {
    title: 'Bu tender boʻyicha muvofiqlikni tekshiring',
    body: 'AI eʼlon matnini va uning hujjatlarini (texnik topshiriq, tender hujjati) oʻqib, har bir talabni manbadagi gapi bilan chiqaradi. Bu bir-ikki daqiqa oladi. Boshqa kompaniya allaqachon tekshirgan tender esa darhol va bepul ochiladi.',
    action: 'Muvofiqlikni tekshirish',
    quota: 'Bugun {limit} tadan {remaining} ta yangi tekshiruv qoldi',
    runningTitle: 'Tender oʻqilmoqda…',
    runningBody:
      'Eʼlon va uning hujjatlari oʻqilmoqda. Odatda bir-ikki daqiqa oladi; sahifa oʻzi yangilanadi.',
    failedTitle: 'Tekshiruv yakunlanmadi',
    failedBody: 'Bu tenderni oʻqib boʻlmadi. Qayta urinib koʻring — takroriy tekshiruv bepul.',
    retry: 'Qayta urinish',
    closed:
      'Bu tender yopilgan yoki tahlil hozir mavjud emas, shuning uchun uni tekshirib boʻlmaydi.',
    quotaExhausted:
      'Bugungi {limit} ta yangi tekshiruv tugadi. Tekshirilgan tenderlar ochiq qoladi; yangilarini ertaga tekshirish mumkin.',
  },
} as const satisfies LocaleMessages<typeof complianceCheckEn>;
