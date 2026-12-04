import type { LocaleMessages } from '../../types.js';
import type { radarEnumsEn } from './radar.en.js';

export const radarEnumsUz = {
  radarCode: {
    submission_period: 'Topshirish muddati',
    deadline_text: 'Eʼlon matnidagi muddat',
    reference_text: 'Eʼlon matnidagi raqam',
    contact_email_text: 'Eʼlon matnidagi e-pochta',
    webmail_contact: 'Bepul pochta xizmatidagi manzil',
    amendment: 'Eʼlonga kiritilgan oʻzgartirish',
    retender: 'Avval ham eʼlon qilingan',
    restrictive_criteria: 'Raqobatni toraytirishi mumkin boʻlgan talablar',
    regulations_edition: 'Xarid qoidalarining tahriri',
    single_bid: 'Yagona taklif',
    lowest_bid_not_awarded: 'Arzonroq baholangan taklif gʻolib boʻlmagan',
    price_above_evaluated: 'Baholangan narxdan yuqori imzolangan',
    price_above_estimate: 'Gʻolib taklif smetadan yuqori',
    mass_rejection: 'Takliflarning koʻpchiligi rad etilgan',
    sanctioned_participant: 'Ishtirokchi chetlatilganlar roʻyxatida',
    direct_selection: 'Toʻgʻridan-toʻgʻri tanlov',
    supplier_concentration: 'Bu buyurtmachida kim yutadi',
    direct_selection_share: 'Toʻgʻridan-toʻgʻri tanlov ulushi',
    single_bid_share: 'Yagona taklif ulushi',
    short_submission_share: 'Qisqa EOI muddatlari',
    mass_rejection_share: 'Koʻp taklif rad etilgan gʻoliblar',
    retender_frequency: 'Qayta eʼlon qilingan paketlar',
    sanctioned_participants: 'Oʻtgan tenderlardagi chetlatilgan firmalar',
    award_anomalies: 'Oʻtgan gʻoliblar eʼlonlaridagi gʻayritabiiy holatlar',
    isr_rating: 'Loyiha baholari',
    disbursement_lag: 'Vaqtga nisbatan mablagʻ oʻzlashtirilishi',
    closing_extension: 'Yopilish sanasi uzaytirilgan',
    cancellation: 'Moliyalashtirish bekor qilingan',
    idle_financing: 'Mablagʻ oʻzlashtirilmayotgan liniya',
    team_lead_change: 'Bank guruh rahbari almashgan',
    inspection_panel: 'Tekshiruv paneli ishi',
  },
  radarCodeHint: {
    submission_period:
      'Firma EOI uchun kamida 10 ish kuni oladi (Qoidalar, XII ilova 7.1 e), xalqaro RFB uchun kamida 30 (5.36). Pintellda qarz oluvchi davlatning bayram kalendari boʻlsa (Oʻzbekiston, Qozogʻiston, Qirgʻiziston, Tojikiston), hisobdan dam olish va bayram kunlari chiqariladi; boshqa joylarda faqat dam olish kunlari: bayram boʻlsa, haqiqiy muddat qisqaroq.',
    deadline_text: 'Eʼlon matnida yozilgan muddat va Bank eʼlon qilgan muddat maydoni.',
    reference_text: 'Eʼlon matnida yozilgan raqam va Bankning raqam maydoni.',
    contact_email_text: 'Eʼlon matnida yozilgan e-pochta va Bankning aloqa maydoni.',
    webmail_contact:
      'Savol yoki hujjatlar tashkilotning oʻz domeni oʻrniga bepul pochta xizmatiga yuboriladi: shu eʼlonda yoki buyurtmachining boshqa eʼlonlarida.',
    amendment:
      'Eʼlon oʻzgartirilgani yoki muddati uzaytirilgani aytilgan. Bank oʻzgartirishni oʻsha eʼlon oʻrnida chop etadi.',
    retender:
      'Buyurtmachining aynan shu paket raqami oraliqda gʻolib eʼlon qilinmay turib qayta eʼlon qilingan; usul pasaytirilganmi.',
    restrictive_criteria:
      'Raqobatni toraytirishi mumkin boʻlgan saralash talablari: uzoq tajriba, faqat bitta davlat, mahalliy litsenziya, aylanma yoki aktivlar chegarasi. Ularni inson baholaydi. Tender taklifnomasi yoki gʻolib eʼlonida buyurtmachining oxirgi beshta qiziqish bildirish soʻrovi oʻqiladi.',
    regulations_edition:
      'Eʼlon buyurtmachi avval keltirgan tahrirdan yoki chiqqanidan keyin 7-tahrirdan (2025-yil sentabr) eskiroq Xarid qoidalari tahririni keltiradi.',
    single_bid: 'Raqobatli usulda bitta taklif; shartnoma hajmiga qarab baholanadi.',
    lowest_bid_not_awarded:
      'Gʻolibnikidan arzonroq baholangan taklif rad etish sababisiz chop etilgan (Qoidalar 5.59–5.61).',
    price_above_evaluated: 'Imzolangan shartnoma narxi va gʻolibning baholangan narxi.',
    price_above_estimate: 'Gʻolib taklif eʼlon qilingan smetadan 20% dan koʻproq yuqori (5.61).',
    mass_rejection:
      'Narxga asoslangan usulda toʻrt va undan koʻp taklifning beshdan uchi rad etilgan.',
    sanctioned_participant:
      'Shu gʻolib eʼlonidagi ishtirokchi yoki konsorsium aʼzosi eʼlon sanasida chetlatilganlar roʻyxatida.',
    direct_selection:
      '100 000 AQSh dollaridan ortiq shartnoma raqobatsiz berilgan (6.8–6.9, 7.13–7.14).',
    supplier_concentration:
      'Bitta firma uch va undan koʻp shartnoma orqali buyurtmachi bergan qiymatning 40% dan koʻpini olgan. Qayta yutish oʻzi odatiy holat.',
    direct_selection_share: 'Buyurtmachi shartnomalarining 30% dan koʻpi raqobatsiz berilgan.',
    single_bid_share:
      'Buyurtmachidagi yagona taklif ulushi va shu davlatdagi Jahon banki shartnomalari ulushi.',
    short_submission_share:
      'Buyurtmachi EOI uchun firmalarga qanchalik tez-tez 10 ish kunidan kam vaqt beradi.',
    mass_rejection_share:
      'Buyurtmachi takliflarning koʻpini qanchalik tez-tez rad etadi, shu davlatdagi Jahon banki shartnomalariga nisbatan.',
    retender_frequency:
      'Soʻnggi uch yilda buyurtmachi paketlarni qanchalik tez-tez qayta eʼlon qiladi.',
    sanctioned_participants:
      'Loyihaning oʻtgan tenderlaridagi ishtirokchilar orasida chetlatilganlar roʻyxatidagi firmalar.',
    award_anomalies:
      'Gʻolib eʼlonlari tekshiruvlari loyihaning oʻtgan shartnomalari boʻyicha; eng jiddiylari koʻrsatiladi.',
    isr_rating:
      'Soʻnggi Amalga oshirish holati hisobotidagi maqsad va amalga oshirish baholari, oldingisiga nisbatan.',
    disbursement_lag:
      'Har bir amaldagi moliyalashtirish liniyasida oʻzlashtirilgan mablagʻ va yopilishgacha oʻtgan vaqt.',
    closing_extension:
      'Hisobotdagi asosiy sanalar boʻyicha yopilish sanasi dastlabkisidan keyinga surilgan.',
    cancellation: 'Amaldagi moliyalashtirish liniyasining bir qismi bekor qilingan.',
    idle_financing:
      'Kuchga kirganiga bir yil va undan koʻp boʻlgan, 5% dan kam oʻzlashtirilgan liniya.',
    team_lead_change: 'Hisobotlarda koʻrsatilgan Bank guruh rahbari almashgan.',
    inspection_panel:
      'Jahon banki Tekshiruv paneliga shu loyiha nomi bilan murojaat yoki Bank roʻyxatidagi loyiha hujjatlari orasida Panel hujjati; mamlakatdagi boshqa ishlar kontekst sifatida.',
  },
  radarReason: {
    not_world_bank: 'Radar faqat Jahon banki eʼlonlarini qamraydi.',
    not_opportunity: 'Faqat ochiq imkoniyatlarga taalluqli.',
    not_award: 'Faqat gʻolib eʼlonlariga taalluqli.',
    no_publication_date: 'Eʼlonda chop etilgan sana yoʻq.',
    no_deadline: 'Eʼlonda muddat yoʻq.',
    amended_publication_date: 'Eʼlon dastlabki chop etilgan sanasi koʻrsatilmay oʻzgartirilgan.',
    individual_consultant: 'Yakka maslahatchilar uchun eng kam muddat yoʻq.',
    no_reoi: 'Buyurtmachi oʻqish uchun birorta qiziqish bildirish soʻrovini eʼlon qilmagan.',
    no_rule_for_method: 'Qoidalar bu usul uchun eng kam muddat belgilamagan.',
    no_body_text: 'Eʼlonda oʻqiladigan matn yoʻq.',
    no_contact_email: 'Aloqa e-pochtasi eʼlon qilinmagan.',
    no_reference: 'Raqam eʼlon qilinmagan.',
    no_award: 'Gʻolib hali eʼlon qilinmagan.',
    non_competitive_method: 'Usul raqobatli emas.',
    not_price_based: 'Usul narx boʻyicha hal qilmaydi.',
    currency_mismatch: 'Narxlar turli valyutalarda.',
    inconsistent_prices: 'Eʼlon qilingan narxlar bir-biriga zid.',
    no_prices: 'Narxlar eʼlon qilinmagan.',
    no_estimate: 'Smeta eʼlon qilinmagan.',
    too_few_bidders: 'Xulosa uchun takliflar juda kam.',
    no_sanctions_list: 'Chetlatilganlar roʻyxati yuklanmagan.',
    stale_sanctions_list: 'Chetlatilganlar roʻyxati eskirgan.',
    no_project: 'Eʼlonda loyiha koʻrsatilmagan.',
    too_few_awards: 'Odatni baholash uchun gʻoliblar eʼlonlari juda kam.',
    too_few_notices: 'Odatni baholash uchun eʼlonlar juda kam.',
    no_isr: 'Amalga oshirish holati hisoboti topilmadi.',
    isr_unparsed: 'Hisobotni oʻqib boʻlmadi.',
    no_disbursement_table: 'Hisobotda oʻzlashtirish jadvali yoʻq.',
    no_key_dates: 'Hisobotda baʼzi yoki barcha moliyalash qatorlari uchun asosiy sanalar yoʻq.',
    no_ratings: 'Hisobotda baholar yoʻq.',
    no_team_lead_history: 'Guruh rahbarlarini solishtirish uchun hisobotlar juda kam.',
    no_panel_data: 'Tekshiruv paneli maʼlumotlari yuklanmagan.',
    no_fx_rate: 'Valyuta uchun kurs yoʻq.',
    no_fx_rate_on_date:
      'Narxlar turli valyutalarda, gʻolib eʼlon qilingan sanaga bir hafta yaqin kurs esa saqlanmagan.',
  },
  radarSeverity: { high: 'Yuqori', medium: 'Oʻrta', low: 'Past', info: 'Maʼlumot uchun' },
  radarConfidence: {
    verified: 'Manbada yozilgan',
    inferred: 'Tarixdan chiqarilgan',
    human_check: 'Inson tekshiruvi kerak',
  },
  radarScope: {
    notice: 'Shu eʼlon',
    award: 'Shu gʻolib eʼloni',
    buyer: 'Buyurtmachi tarixi',
    project: 'Loyiha holati',
  },
  radarBasis: {
    rule: 'Bank qoidasi',
    peer: 'Oʻxshashlarga nisbatan',
    fact: 'Eʼlon qilingan faktlar',
  },
  radarEvidenceKind: {
    notice_text: 'Eʼlon matni',
    notice_fields: 'Eʼlon maydonlari',
    award_text: 'Gʻolib eʼloni',
    isr: 'Amalga oshirish hisoboti',
    sanctions_list: 'Chetlatilganlar roʻyxati',
    panel_case: 'Tekshiruv paneli',
    computed: 'Eʼlonlardan hisoblangan',
  },
} satisfies LocaleMessages<typeof radarEnumsEn>;
