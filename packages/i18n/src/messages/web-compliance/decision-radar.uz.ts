import type { LocaleMessages } from '../../types.js';
import type { decisionRadarEn } from './decision-radar.en.js';

export const decisionRadarUz = {
  title: 'Buyurtmachiga savollar',
  lead: 'Xavf radari bularni eʼlon qilingan maʼlumotlardan topdi. Har biri taklif berishdan oldin buyurtmachiga beriladigan savol, qonunbuzarlik haqidagi xulosa emas.',
  advice:
    'Oʻqiy olgan barcha toʻsiq va minimal mezonlar bajarilgan, lekin xavf radari bu xarid boʻyicha savollar topdi. Topshirishdan oldin ularni buyurtmachiga bering.',
  none: 'Xavf radari bu tenderni tekshirdi va yuqori yoki oʻrta darajadagi signal topmadi.',
  minor: '{count, plural, other {Yana # ta past darajali signal «Xavf signallari» blokida.}}',
  notChecked:
    '{count, plural, other {# ta tekshiruv maʼlumot yetishmagani uchun bajarilmadi, shuning uchun ular toza deb hisoblanmaydi.}}',
  projectPending:
    'Buyurtmachining tarixi va loyiha holati amaldagi qoidalar boʻyicha hali tekshirilmagan: ular bu yerda yoʻq, lekin bu toza degani emas.',
  pending:
    'Xavf radari bu tenderni amaldagi qoidalar boʻyicha hali tekshirmagan. Bu toza natija emas: keyinroq qayta qarang.',
  unsupported:
    'Xavf radari faqat Jahon banki tenderlarini tekshiradi, shuning uchun bu tender xavf signallariga tekshirilmagan.',
  unread:
    'Xavf radarini hozir oʻqib boʻlmadi, shuning uchun uning signallari bu tavsiyada hisobga olinmagan.',
  evidence: 'Dalillar va manbalar «Xavf signallari» blokida',
  question: {
    submission_period:
      'Nega topshirish muddati Bank belgilagan eng kam muddatdan qisqa va buyurtmachi uni uzaytiradimi?',
    deadline_text: 'Qaysi muddat amal qiladi: eʼlon matnidagisimi yoki Bank maydonidagisimi?',
    reference_text: 'Taklifda qaysi maʼlumotnoma raqami koʻrsatilishi kerak?',
    contact_email_text: 'Savollar va taklif qaysi e-pochta manziliga yuborilishi kerak?',
    webmail_contact:
      'Bepul pochta xizmatidagi manzil bu tender uchun agentlikning rasmiy kanalimi?',
    amendment: 'Oʻzgartirish nimani oʻzgartirdi va topshirish muddati oʻz kuchidami?',
    retender: 'Nega bu paket qayta eʼlon qilindi va oldingi bosqichdan beri nima oʻzgardi?',
    restrictive_criteria:
      'Topshiriq uchun bu mezonlar zarurmi va buyurtmachi teng qiymatli tajribani qabul qiladimi?',
    regulations_edition: 'Bu tanlov Bank xarid qoidalarining qaysi nashriga boʻysunadi?',
    single_bid:
      'Nega shartnomaga bitta taklif tushdi va buyurtmachi raqobatni kengaytirish uchun nima qilyapti?',
    lowest_bid_not_awarded:
      'Nega arzonroq baholangan taklif gʻolib boʻlmadi va takliflar qanday tartiblandi?',
    price_above_evaluated: 'Nega shartnoma baholangan narxdan yuqori narxda imzolandi?',
    price_above_estimate:
      'Nega shartnoma buyurtmachining oʻz smetasidan oshdi va bu tender byudjeti realmi?',
    mass_rejection: 'Nega takliflarning koʻpi rad etildi va ular qaysi talablarga javob bermadi?',
    sanctioned_participant:
      'Buyurtmachi ishtirokchilarni chetlatilganlar roʻyxatlari boʻyicha qanday tekshirdi va roʻyxatdagi firma bilan nima qilindi?',
    direct_selection: 'Nega bu shartnoma raqobatsiz, toʻgʻridan-toʻgʻri tanlov bilan berildi?',
    supplier_concentration:
      'Bu buyurtmachining shartnomalarini asosan bitta firma yutadimi va bu tender boshqalar uchun haqiqatan ochiqmi?',
    direct_selection_share: 'Nega bu buyurtmachi koʻp shartnomalarni raqobatsiz beradi?',
    single_bid_share: 'Nega bu buyurtmachining koʻp tenderlariga bittadan taklif tushadi?',
    short_submission_share:
      'Nega bu buyurtmachi koʻpincha javob uchun Bank belgilagan eng kam muddatdan kam vaqt beradi?',
    mass_rejection_share: 'Nega bu buyurtmachi koʻp takliflarni rad etadi?',
    retender_frequency: 'Nega bu buyurtmachi paketlarni tez-tez qayta eʼlon qiladi?',
    sanctioned_participants:
      'Bu buyurtmachi oʻtgan shartnomalarda chetlatilgan firmalar bilan qanday ish tutgan?',
    award_anomalies:
      'Bu buyurtmachining oʻtgan shartnomalaridagi nomuvofiqliklar nima bilan izohlanadi?',
    isr_rating: 'Loyiha amalga oshirish reytingining pasayishiga qanday javob beryapti?',
    disbursement_lag: 'Loyiha moliyalashtirishi bu shartnomani oxirigacha toʻlashga yetadimi?',
    closing_extension: 'Loyiha bu shartnoma tugagunicha ochiq qoladimi?',
    cancellation: 'Bekor qilingan moliyalashtirish bu shartnoma byudjetiga taʼsir qiladimi?',
    idle_financing:
      'Nega loyiha juda kam mablagʻ oʻzlashtirgan va bu shartnoma moliyalashtirilganmi?',
    team_lead_change: 'Bankning loyiha jamoasi oʻzgardimi va bu muddatlarga taʼsir qiladimi?',
    inspection_panel:
      'Tekshiruv paneli ishi loyihaning bu shartnoma xizmat qiladigan qismiga tegishlimi?',
  },
} as const satisfies LocaleMessages<typeof decisionRadarEn>;
