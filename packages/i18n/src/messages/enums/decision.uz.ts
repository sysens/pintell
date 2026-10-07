import type { LocaleMessages } from '../../types.js';
import type { decisionEnumsEn } from './decision.en.js';

export const decisionEnumsUz = {
  gateKind: {
    deadline: 'Topshirish muddati',
    eligibility: 'Mos davlat',
    registration: 'Bank tizimida roʻyxatdan oʻtish',
    language: 'Ariza tili',
    debarment: 'Ishtirokdan chetlatish',
    jv_rules: 'Qoʻshma korxona qoidalari',
    bidder_kind: 'Kim ishtirok eta oladi',
  },
  recommendation: {
    submit: 'EOI topshiring',
    complete_profile: 'Avval profilingizni toʻldiring',
    clarify: 'Topshirishdan oldin buyurtmachidan soʻrang',
    consider_jv: 'Yolgʻiz topshirmang: qoʻshma korxonani koʻrib chiqing',
    do_not_submit: 'Topshirmang',
    closed: 'Topshirish muddati oʻtgan',
  },
  requirementTier: {
    gate: 'Toʻsiq mezoni',
    minimum: 'Minimal mezon',
    graded: 'Ball beriladigan mezon',
    strategic: 'Topshirish qoidasi',
  },
  ambiguityFlag: {
    value_basis_unclear: 'Shartnoma yoki loyiha qiymati ekani noaniq',
    jv_application_unclear: 'Qoʻshma korxonada har bir aʼzoga yoki birgalikda ekani noaniq',
    period_unclear: 'Tajriba davri noaniq',
    role_unclear: 'Firmadan talab qilingan rol noaniq',
    scope_unclear: 'Oʻxshash ish nima ekani noaniq',
    threshold_unclear: 'Chegara qiymati noaniq',
    currency_unclear: 'Valyuta noaniq',
    versions_conflict: 'Til versiyalari bir-biriga zid',
  },
  jvEvaluation: {
    combined: 'Aʼzolar tajribasi birgalikda',
    each_member: 'Har bir aʼzo alohida',
    lead_only: 'Faqat yetakchi aʼzo',
  },
} satisfies LocaleMessages<typeof decisionEnumsEn>;
