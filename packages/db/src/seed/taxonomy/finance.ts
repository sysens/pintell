import type { ExpertFamilySeed } from '../types.js';

export const FINANCE_ECONOMICS_AUDIT: ExpertFamilySeed = {
  slug: 'finance-economics-audit',
  name: {
    en: 'Finance, economics and audit',
    uz: 'Moliya, iqtisodiyot va audit',
    ru: 'Финансы, экономика и аудит',
  },
  roles: [
    {
      slug: 'financial-management-specialist',
      name: {
        en: 'Financial Management Specialist',
        uz: 'Moliyaviy boshqaruv mutaxassisi',
        ru: 'Специалист по финансовому управлению',
      },
      signalTerms: ['IPSAS', 'interim financial report', 'designated account'],
    },
    {
      slug: 'financial-analyst',
      name: {
        en: 'Financial Analyst / Modeller',
        uz: 'Moliyaviy tahlilchi / Moliyaviy modellashtirish mutaxassisi',
        ru: 'Финансовый аналитик / Специалист по финансовому моделированию',
      },
      signalTerms: ['FIRR', 'WACC', 'financial model'],
    },
    {
      slug: 'economist',
      name: {
        en: 'Economist',
        uz: 'Iqtisodchi',
        ru: 'Экономист',
      },
      signalTerms: ['EIRR', 'cost-benefit analysis', 'economic analysis'],
    },
    {
      slug: 'tariff-regulatory-economist',
      name: {
        en: 'Tariff / Regulatory Economist',
        uz: 'Tariflar / Tartibga solish bo‘yicha iqtisodchi',
        ru: 'Экономист по тарифам / регулированию',
      },
      signalTerms: ['tariff study', 'cost of service', 'RAB'],
    },
    {
      slug: 'auditor',
      name: {
        en: 'Auditor / Internal Control',
        uz: 'Auditor / Ichki nazorat',
        ru: 'Аудитор / Внутренний контроль',
      },
      signalTerms: ['ISA', 'audit of project financial statements'],
    },
    {
      slug: 'fiduciary-integrity-specialist',
      name: {
        en: 'Fiduciary / Integrity Specialist',
        uz: 'Fidutsiar nazorat / Halollik bo‘yicha mutaxassis',
        ru: 'Специалист по фидуциарному контролю / добросовестности',
      },
      signalTerms: ['fiduciary review', 'anti-corruption', 'INT'],
    },
  ],
};
