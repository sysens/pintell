import type { LocaleMessages } from '../../types.js';
import type { radarFindingEnumsEn } from './radar-findings.en.js';

/** Values are written after a colon or in brackets, never with a suffix glued to them. */
export const radarFindingEnumsUz = {
  radarFinding: {
    submission_period_short:
      'Chop etilgan: {published}, muddat: {deadline}. {businessDays, plural, other {# ish kuni}} (eng kami {minimum}). {holidaysCounted, select, true {{holidays, plural, =0 {Davr ichida {country} bayram kunlari yoʻq.} other {{country} bayram kunlaridan # tasi hisobga kirmadi.}}} other {Bayram kunlari chiqarilmagan: Pintellda bu sanalar uchun {country} bayram kalendari yoʻq.}}{holidaysPending, select, true { Sanasi hali eʼlon qilinmagani uchun chiqarilmagan: {pendingHolidays}.} other {}}',
    submission_period_typo:
      'Chop etilgan sana va muddat bir xil ({deadline}): katta ehtimol bilan sana xato kiritilgan. Matndagi muddatni tekshiring.',
    deadline_date_differs: 'Eʼlon matnida: {text}. Bankning muddat maydonida: {field}.',
    deadline_time_differs: 'Vaqt farq qiladi. Eʼlon matnida: {text}. Bank maydonida: {field}.',
    reference_differs: 'Eʼlon matnida: {text}. Bankning raqam maydonida: {field}.',
    contact_email_differs: 'Eʼlon matnida: {text}. Bankning aloqa maydonida: {field}.',
    deadline_time_not_stated:
      'Bank maydonida: {field}. Eʼlon matnida: {text}, vaqt koʻrsatilmagan.',
    webmail_contact: '{email} — bepul pochta xizmati manzili, tashkilotning oʻz domeni emas.',
    webmail_contact_buyer:
      'Shu buyurtmachining boshqa eʼlonlarida bepul pochta manzili berilgan: {emails} (eʼlonlar: {notices}, oxirgisi: {latest}). Manzilni agentlik bilan tasdiqlang va bu eʼlonda yoʻq manzilga hech narsa yubormang.',
    amended_in_place: 'Matnda: “{marker}”. Matndagi muddat: {deadline}.',
    retender_method_change:
      'Eʼlonlar soni: {rounds} ({first} – {last}), usullar: {methods}. Yoʻl-yoʻlakay raqobat pasaytirilgan.',
    retender_same_method: 'Eʼlonlar soni: {rounds} ({first} – {last}), usullar: {methods}.',
    criteria_long_experience: 'Uzoq tajriba talab qilinadi: “{criterion}”.',
    criteria_many_similar: 'Koʻp oʻxshash topshiriq talab qilinadi: “{criterion}”.',
    criteria_country_experience: 'Faqat bitta davlatdagi tajriba talab qilinadi: “{criterion}”.',
    criteria_local_licence:
      'Mahalliy litsenziya yoki roʻyxatdan oʻtish talab qilinadi: “{criterion}”.',
    criteria_turnover: 'Moliyaviy chegara qoʻyilgan: “{criterion}”.',
    criteria_buyer_reoi:
      'Buyurtmachining qiziqish bildirish soʻrovida ({notice}, {noticeDate}): “{criterion}”.',
    regulations_older_edition:
      '{cited, select, Guidelines {2016 yilgi Qoidalardan oldingi Xarid yoʻriqnomasi keltirilgan.} other {Qoidalar tahriri: {cited}. Buyurtmachi avval keltirgan tahrir: {newer} ({newerDate}, {newerNotice}).}}',
    regulations_superseded_edition:
      'Eʼlon sanasi: {published}. Keltirilgan Qoidalar tahriri: {cited}; amaldagisi 7-tahrir (2025-yil sentabr). Kredit kelishuvi eski tahrirni belgilagan boʻlsa, bu toʻgʻri: uning band raqamlari 7-tahrirnikidan farq qilishi mumkin.',
    single_bid: 'Bitta taklif: {winner} ({method}), {usd}.',
    lowest_bid_not_awarded:
      '{lowest} taklifi: {lowestPrice}. Gʻolib {winner} taklifi: {winnerPrice}, farq: +{gap}. {lowest} rad etilganlar qatorida yoʻq.',
    price_above_evaluated:
      'Baholangan narx: {evaluated}, imzolangan narx: {signed}. Farq: +{uplift}. {converted, select, true {AQSH dollarida, {rateDate} kursi boʻyicha; eʼlonda: {evaluatedPrinted} va {signedPrinted}.} other {}}',
    price_above_evaluated_tax:
      'Imzolangan narx baholanganidan {uplift} yuqori ({evaluated} → {signed}): bu soliq stavkasi miqdori yoki shu yerdagi boshqa shartnomalardagi oshish bilan bir xil. Katta ehtimol bilan soliq baholashga kiritilmagan. {converted, select, true {AQSH dollarida, {rateDate} kursi boʻyicha; eʼlonda: {evaluatedPrinted} va {signedPrinted}.} other {}}',
    price_above_evaluated_multiple:
      'Eʼlonda imzolangan narx baholanganidan aynan {multiple} baravar ({evaluated} → {signed}). Katta ehtimol bilan yozuv xatosi: shartnomani tekshiring. {converted, select, true {AQSH dollarida, {rateDate} kursi boʻyicha; eʼlonda: {evaluatedPrinted} va {signedPrinted}.} other {}}',
    price_above_estimate:
      '{priceKind, select, evaluated {Baholangan taklif} other {Imzolangan narx}}: {price}, smeta: {estimate}. Farq: +{over}. {converted, select, true {AQSH dollarida, {rateDate} kursi boʻyicha; eʼlonda narx {pricePrinted}, smeta {estimatePrinted}.} other {}}',
    mass_rejection: 'Rad etilgan takliflar: {rejected} / {bids}. Koʻrsatilgan sabablar: {reasons}.',
    sanctioned_name_match:
      '{participant} ({role}) roʻyxatdagi “{listed}” bilan mos keladi. Chetlatgan: {sanctionedBy} ({period}). {debarredOnDate, select, true {Gʻolib eʼloni sanasida roʻyxatda boʻlgan.} other {Gʻolib eʼloni sanasida roʻyxatda boʻlmagan.}} {barsBankTenders, select, true {} other {Bu Bank tenderlarida ishtirokni taqiqlashi aniqlanmagan.}}',
    sanctioned_name_similar:
      '{participant} ({role}) roʻyxatdagi “{listed}” ga oʻxshaydi (chetlatgan: {sanctionedBy}). Bu aynan oʻsha firma ekanini inson tasdiqlashi kerak.',
    direct_selection_large: 'Toʻgʻridan-toʻgʻri tanlangan: {winner} ({method}), {usd}.',
    direct_selection_un_agency:
      'Toʻgʻridan-toʻgʻri tanlangan BMT agentligi: {winner} ({method}), {usd}. Qoidalar bunga ruxsat beradi.',
    supplier_concentration:
      '{firm}: yutgan shartnomalar {wins}, jami {usd} — buyurtmachi bergan qiymatning {share}.',
    incumbent:
      '{firm}: bu yerda yutgan shartnomalar {wins}, qiymat ulushi {share}. Qayta yutish odatiy hol: bu maʼlumot uchun.',
    direct_selection_share: 'Raqobatsiz berilgan shartnomalar: {direct} / {awards} ({share}).',
    single_bid_share:
      'Bitta taklifli raqobatli shartnomalar: {single} / {awards} ({share}). Davlat boʻyicha Jahon banki shartnomalarida: {peerShare}.',
    short_submission_share: '10 ish kunidan kam muddatli EOI lar: {short} / {checked} ({share}).',
    mass_rejection_share:
      'Takliflarning koʻpi rad etilgan narxga asoslangan shartnomalar: {mass} / {awards} ({share}). Davlat boʻyicha: {peerShare}.',
    retender_frequency:
      'Qayta eʼlon qilingan paketlar: {families}, jami eʼlonlar: {advertised} ({share}; davr boshi: {since}). Usul pasaytirilgani: {dropped}.',
    isr_rating_downgrade:
      '{rating, select, pdo {Maqsad bahosi} other {Amalga oshirish bahosi}} tushgan: {previous} → {current} (hisobot № {sequence}, {archivedOn}).',
    isr_rating_unsatisfactory:
      '{rating, select, pdo {Maqsad bahosi} other {Amalga oshirish bahosi}}: {current} (hisobot № {sequence}, {archivedOn}).',
    disbursement_lag:
      '{loan}: oʻzlashtirilgan {percent} (jami {revised}), oʻtgan vaqt {elapsed}. Yopilish: {closing}, {monthsLeft, plural, other {# oy}} qoldi.',
    closing_extension:
      '{loan}: yopilish sanasi {original} → {revised}, {months, plural, other {# oyga}} surilgan. Qayta tuzishlar: {restructurings}. Oʻqilgan hisobotlardagi yangi yopilish sanalari: {extensions}.',
    cancellation: '{loan}: bekor qilingan {cancelled} (jami {original}, {share}).',
    idle_financing:
      '{loan}: oʻzlashtirilgan {percent} (jami {revised}, loyiha moliyasining {share}). Kuchga kirgan: {effective}.',
    team_lead_change:
      'Guruh rahbari almashgan: {previous} ({previousIsr} hisoboti) → {current} ({currentIsr} hisoboti).',
    inspection_panel_case:
      'Ish: “{case}” ({year}), bosqich: {stage}.{matchedBy, select, name { Loyiha nomi boʻyicha topildi ({country}): aynan shu loyiha ekanini tekshiring.} other {}}',
    inspection_panel_document:
      'Bank bu loyiha hujjatlari orasida “{docType}” hujjatini koʻrsatadi ({date}): {title}.',
    inspection_panel_country:
      '{country} boʻyicha Tekshiruv panelida yana {cases, plural, other {# ta ish}} bor, hech biri bu loyihani nomlamaydi; eng soʻnggisi: “{latest}” ({latestYear}). Bu kontekst, xavf emas.',
  },
} satisfies LocaleMessages<typeof radarFindingEnumsEn>;
