import type { LocaleMessages } from '../../types.js';
import type { opportunityEnumsEn } from './opportunity.en.js';

export const opportunityEnumsUz = {
  opportunityKind: {
    current: 'Arizalar qabul qilinmoqda',
    upcoming: 'Eʼlon qilingan, qabul hali boshlanmagan',
    potential: 'Loyiha rejasi boʻyicha kutilmoqda',
  },
  opportunityKindShort: {
    current: 'Ochiq',
    upcoming: 'Eʼlon qilingan',
    potential: 'Loyiha rejasida',
  },
  sector: {
    agriculture: 'Qishloq xoʻjaligi va tabiiy resurslar',
    education: 'Taʼlim',
    energy: 'Energetika',
    environment: 'Atrof-muhit va iqlim',
    finance: 'Moliya',
    health: 'Sogʻliqni saqlash',
    social_protection: 'Ijtimoiy himoya',
    industry_trade: 'Sanoat va savdo',
    ict: 'Axborot-kommunikatsiya texnologiyalari',
    public_administration: 'Davlat boshqaruvi',
    transport: 'Transport',
    water_urban: 'Suv taʼminoti va shahar xizmatlari',
    multisector: 'Koʻp tarmoqli',
  },
  budgetType: { estimated: 'Taxminiy byudjet', maximum: 'Maksimal byudjet (yuqori chegara)' },
  expertOrigin: { international: 'Xalqaro', national: 'Milliy' },
  evaluationPart: {
    firm_experience: 'Firmaning malakasi va tajribasi',
    approach: 'Yondashuv va metodologiya',
    personnel: 'Xodimlar',
    other: 'Boshqa',
  },
  personnelAspect: {
    general_qualifications: 'Umumiy malaka',
    project_experience: 'Loyiha yoʻnalishidagi tajriba',
    country_experience: 'Mamlakat yoki mintaqadagi tajriba',
    organization_experience: 'Xalqaro firma yoki tashkilotlardagi tajriba',
  },
  factOrigin: {
    source_form: 'Bankning rasmiy shaklidan',
    extracted: 'Hujjatlardan ajratib olingan',
  },
  tenderView: {
    forecasting: 'Xaridlar prognozi',
    job_board: 'Konsultantlar uchun vakansiyalar',
  },
  positionAssessment: {
    scored: 'Ballar bilan baholanadi',
    pass_fail: 'Mos keladi / mos kelmaydi',
  },
} satisfies LocaleMessages<typeof opportunityEnumsEn>;
