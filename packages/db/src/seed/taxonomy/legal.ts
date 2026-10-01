import type { ExpertFamilySeed } from '../types.js';

export const LEGAL_AND_REGULATORY: ExpertFamilySeed = {
  slug: 'legal-and-regulatory',
  name: {
    en: 'Legal and regulatory',
    uz: 'Huquqiy va me’yoriy masalalar',
    ru: 'Правовые и регуляторные вопросы',
  },
  roles: [
    {
      slug: 'legal-counsel-infrastructure',
      name: {
        en: 'Legal Counsel (Infrastructure)',
        uz: 'Yuridik maslahatchi (infratuzilma)',
        ru: 'Юрисконсульт (инфраструктура)',
      },
      signalTerms: ['legal due diligence', 'loan agreement'],
    },
    {
      slug: 'ppp-concession-lawyer',
      name: {
        en: 'PPP / Concession Lawyer',
        uz: 'Davlat-xususiy sheriklik (DXSH) / Konsessiyalar bo‘yicha yurist',
        ru: 'Юрист по ГЧП / концессиям',
      },
      signalTerms: ['concession agreement', 'PPP framework', 'bankability'],
    },
    {
      slug: 'public-procurement-law-expert',
      name: {
        en: 'Public Procurement Law Expert',
        uz: 'Davlat xaridlari huquqi bo‘yicha ekspert',
        ru: 'Эксперт по законодательству о государственных закупках',
      },
      signalTerms: ['procurement law reform', 'UNCITRAL Model Law'],
    },
    {
      slug: 'regulatory-reform-specialist',
      name: {
        en: 'Regulatory Reform Specialist',
        uz: 'Tartibga solish islohoti bo‘yicha mutaxassis',
        ru: 'Специалист по регуляторной реформе',
      },
      signalTerms: ['regulatory impact assessment', 'licensing regime'],
    },
    {
      slug: 'land-property-law-expert',
      name: {
        en: 'Land / Property Law Expert',
        uz: 'Yer / Mulk huquqi bo‘yicha ekspert',
        ru: 'Эксперт по земельному / имущественному праву',
      },
      signalTerms: ['land code', 'cadastre', 'title registration'],
    },
    {
      slug: 'compliance-aml-specialist',
      name: {
        en: 'Compliance / AML Specialist',
        uz: 'Komplayens / Jinoiy daromadlarni legallashtirishga qarshi kurashish (AML) mutaxassisi',
        ru: 'Специалист по комплаенсу / противодействию отмыванию доходов (AML)',
      },
      signalTerms: ['sanctions screening', 'debarment', 'KYC'],
    },
  ],
};
