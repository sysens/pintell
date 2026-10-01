import type { LocaleMessages } from '../../types.js';
import type { productEnumsEn } from './product.en.js';

export const productEnumsUz = {
  contactPurpose: {
    submission: 'Takliflarni shu yerga yuboring',
    enquiry: 'Savollar uchun',
    tor: 'Texnik topshiriqni soʻrash',
  },
  contactOrigin: {
    notice_fields: 'Eʼlonning kontakt maydonlari',
    notice_body: 'Eʼlon matni',
    project_feed: 'Loyiha maʼlumotlari',
    project_esrs: 'Loyihaning ESRS hujjati',
  },
  torState: {
    link: 'Havola eʼlon qilingan',
    email: 'Elektron pochta orqali soʻrab olish mumkin',
    mention: 'Tilga olingan, lekin havola yoki manzil yoʻq',
    none: 'Tilga olinmagan',
  },
  noticeLinkKind: {
    tor: 'Texnik topshiriq',
    bidding: 'Tender hujjati',
    other: 'Eʼlondagi havola',
  },
  documentStage: {
    awaiting_upload: 'Yuklanishini kutmoqda',
    queued: 'Navbatda',
    fetching: 'Yuklab olinmoqda',
    parsing: 'Matn oʻqilmoqda',
    extracting: 'Talablar oʻqilmoqda',
    indexing: 'Qidiruvga tayyorlanmoqda',
    ready: 'Tayyor',
    failed: 'Xatolik',
  },
  extractionState: {
    none: 'Hali oʻqilmagan',
    queued: 'Navbatda',
    running: 'Oʻqilmoqda',
    done: 'Oʻqilgan',
    failed: 'Xatolik',
  },
  requirementGroup: {
    eligibility: 'Ishtirok huquqi',
    financial: 'Moliyaviy imkoniyat',
    experience: 'Tajriba',
    quality: 'Sifat va malaka',
    other: 'Boshqa talablar',
  },
  matchDimension: {
    sector: 'Soha',
    experience: 'Tajriba',
    geography: 'Geografiya',
    financial: 'Moliyaviy imkoniyat',
  },
  matchReason: {
    sector_match: 'Sohangiz mos keladi',
    sector_related: 'Sohangiz yaqin',
    sector_mismatch: 'Sohangiz mos kelmaydi',
    sector_unknown: 'Soha aniqlanmagan',
    experience_contracts_met: 'Oʻxshash shartnomalar yetarli',
    experience_contracts_short: 'Oʻxshash shartnomalar talabdan kam',
    experience_years_met: 'Tajriba yillari yetarli',
    experience_years_short: 'Tajriba yillari talabdan kam',
    experience_unknown: 'Tajriba aniqlanmagan',
    geography_country_match: 'Bu davlatda ishlagansiz',
    geography_region_match: 'Bu mintaqada ishlagansiz',
    geography_no_presence: 'Bu davlat yoki mintaqada hali ishlamagansiz',
    geography_unknown: 'Geografiya aniqlanmagan',
    financial_turnover_met: 'Aylanma talabga javob beradi',
    financial_turnover_short: 'Aylanma talabdan past',
    financial_currency_mismatch: 'Summalar turli valyutalarda, almashuv kursi yoʻq',
    financial_unknown: 'Moliyaviy imkoniyat aniqlanmagan',
    eligibility_passed: 'Barcha majburiy talablar bajarilgan',
    eligibility_failed: 'Majburiy talablardan biri bajarilmagan',
    eligibility_unknown: 'Majburiy talablar hali aniqlanmagan',
    no_requirements: 'Bu tenderdan hali talablar oʻqilmagan',
  },
  citationSourceType: {
    notice: 'Eʼlon matni',
    document: 'Hujjat',
    award: 'Shartnoma natijasi',
    record: 'Tender yozuvi',
  },
  chatStage: {
    retrieving: 'Arxivdan qidirilmoqda…',
    reading: 'Manbalar oʻqilmoqda…',
    writing: 'Javob yozilmoqda…',
    degraded: 'Faqat kalit soʻz mosliklari asosida javob berilmoqda',
    empty: 'Mos maʼlumot topilmadi',
  },
  retrievalDegradedReason: {
    embeddings_unavailable:
      'Maʼno boʻyicha qidiruv oʻchirilgan, shuning uchun bular eʼlon matnlaridagi kalit soʻz mosliklari.',
    embeddings_failed:
      'Savolni maʼno boʻyicha qidiruvga tayyorlab boʻlmadi, shuning uchun bular kalit soʻz mosliklari.',
    vector_search_failed:
      'Maʼno indeksiga ulanib boʻlmadi, shuning uchun bular kalit soʻz mosliklari. Hech narsa yoʻqolmaydi — indeksni qayta qurish mumkin.',
    lexical_search_failed:
      'Kalit soʻz boʻyicha qidiruv ishlamadi, shuning uchun faqat maʼno boʻyicha mosliklar koʻrsatilmoqda.',
  },
  notificationKind: {
    saved_search_match: 'Saqlangan qidiruv boʻyicha yangi tenderlar',
    deadline_reminder: 'Topshirish muddati yaqinlashmoqda',
    document_ready: 'Hujjat qayta ishlandi',
    document_failed: 'Hujjatni qayta ishlab boʻlmadi',
    organization_confirmed: 'Tashkilot tasdiqlandi',
    organization_rejected: 'Tashkilot tasdiqlanmadi',
    quota_warning: 'Oylik limit tugab bormoqda',
  },
  enrichStep: {
    classify: 'Tenderlarni turkumlash',
    parse_awards: 'Shartnoma natijalarini tahlil qilish',
    sync_projects: 'Loyihalarni yangilash',
    enrich_websites: 'Gʻoliblar veb-saytlarini topish',
    enrich_team_leads: 'Jamoa rahbarlarini aniqlash',
  },
} satisfies LocaleMessages<typeof productEnumsEn>;
