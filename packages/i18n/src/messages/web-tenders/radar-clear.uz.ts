import type { LocaleMessages } from '../../types.js';
import type { tenderRadarClearEn } from './radar-clear.en.js';

export const tenderRadarClearUz = {
  radarClear: {
    submission_period:
      '{published} dan {deadline} gacha {businessDays} ish kuni, eng kami {minimum} boʻlishi kerak.',
    deadline_text: 'Matn va muddat maydoni bir xil: {textDate}.',
    reference_text: 'Matnda {reference} dan farq qiladigan raqam yoʻq.',
    contact_email_text: 'Matnda {email} ga zid manzil yoʻq.',
    webmail_contact:
      '{emails, plural, other {# ta aloqa manzili oʻqildi}}; hech biri bepul pochtada emas, buyurtmachining boshqa eʼlonlarida ham.',
    amendment: 'Eʼlon matnida oʻzgartirish yoki muddat uzaytirilgani aytilmagan.',
    retender:
      'Bu paketning na oʻz raqami bilan, na buyurtmachi oʻsha nom bilan keyingi raqamga surgan raqam bilan (…-3 → -4, …-002 → …-002/1) oraliqda gʻolib eʼlonisiz oldingi eʼloni yoʻq.',
    restrictive_criteria: 'Oʻqilgan qiziqish bildirish soʻrovlarida toraytiruvchi talab topilmadi.',
    regulations_edition: 'Keltirilgan tahrir: {edition}; buyurtmachi avval keltirgandan eski emas.',
    single_bid: 'Raqobatli usulda {bids, plural, other {# ta alohida taklif}}.',
    lowest_bid_not_awarded:
      '{evaluated, plural, =0 {Solishtirish uchun boshqa baholangan taklif yoʻq.} other {Yana # ta baholangan taklif, hech biri gʻolibnikidan arzon emas.}}',
    price_above_evaluated:
      'Imzolangan narx {signed}, baholangani {evaluated}: farq 5% dan oshmaydi.',
    price_above_estimate: '{price}, smeta {estimate}: farq 20% dan oshmaydi.',
    mass_rejection: '{bids} ta taklifdan {rejected} tasi rad etilgan.',
    sanctioned_participant:
      '{participants, plural, other {# ta ishtirokchi va aʼzo}} {listEntries} ta yozuv bilan solishtirildi; hech bir nom mos kelmadi.{listedFromCountry, select, null {} other { Eʼlon davlatidan yozuvlar: {listedFromCountry}.}}',
    direct_selection: '{usd}: 100 000 AQSh dollari chegarasidan past.',
    supplier_concentration:
      '{awards, plural, other {# ta narxli shartnoma}} {firms} ta firmaga berilgan; hech bir firma ikki marta yutmagan.',
    direct_selection_share: '{awards} ta shartnomadan {direct} tasi raqobatsiz berilgan ({share}).',
    single_bid_share:
      '{awards} ta raqobatli shartnomadan {single} tasida bitta taklif ({share}; davlat boʻyicha {peerShare}).',
    short_submission_share: '{checked} ta EOI dan {short} tasining muddati qisqa ({share}).',
    mass_rejection_share:
      '{awards} ta narxga asoslangan shartnomadan {mass} tasida takliflarning koʻpi rad etilgan ({share}).',
    retender_frequency:
      '{since} dan beri {advertised} ta eʼlon orasida qayta eʼlon qilingan paket yoʻq.',
    sanctioned_participants:
      'Oʻtgan {awards} ta shartnoma ishtirokchilari va aʼzolari tekshirildi ({participants}); hech bir nom mos kelmadi.{listedFromCountry, select, null {} other { Loyiha davlatidan yozuvlar: {listedFromCountry}.}}',
    award_anomalies:
      'Gʻolib eʼlonlari tekshiruvlari oʻtgan {awards} ta shartnoma boʻyicha ishladi; hech biri belgilanmadi.',
    isr_rating:
      '{archivedOn} sanali № {sequence} hisobot: hech bir baho tushmagan, hech biri Moderately Unsatisfactory yoki undan past emas.',
    disbursement_lag:
      'Soʻnggi hisobotda {lines, plural, other {# ta moliyalashtirish liniyasi}}; hech biri vaqtidan orqada emas.',
    closing_extension:
      'Soʻnggi hisobotda {lines, plural, other {# ta moliyalashtirish liniyasi}}; hech bir yopilish sanasi surilmagan.',
    cancellation:
      'Soʻnggi hisobotda {lines, plural, other {# ta moliyalashtirish liniyasi}}; hech biri qisman bekor qilinmagan.',
    idle_financing:
      'Soʻnggi hisobotda {lines, plural, other {# ta moliyalashtirish liniyasi}}; bir yildan oshib, 5% dan kam oʻzlashtirilgani yoʻq.',
    team_lead_change: '{reports} ta hisobotda almashinuv yoʻq; soʻnggisida: {leaders}.',
    inspection_panel:
      'Tekshiruv panelining {cases} ta ishidan hech biri {project} ni yoki uning davlatini atamaydi, Bank ham u uchun Panel hujjatini koʻrsatmaydi.',
  },
} satisfies LocaleMessages<typeof tenderRadarClearEn>;
