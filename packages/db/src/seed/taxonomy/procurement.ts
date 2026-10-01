import type { ExpertFamilySeed } from '../types.js';

export const PROCUREMENT_AND_CONTRACT: ExpertFamilySeed = {
  slug: 'procurement-and-contract',
  name: {
    en: 'Procurement and contract',
    uz: 'Xaridlar va shartnomalar',
    ru: 'Закупки и контракты',
  },
  roles: [
    {
      slug: 'procurement-specialist',
      name: {
        en: 'Procurement Specialist',
        uz: 'Xaridlar bo‘yicha mutaxassis',
        ru: 'Специалист по закупкам',
      },
      signalTerms: ['STEP', 'prior review', 'ICB', 'NCB', 'RFB', 'procurement plan'],
    },
    {
      slug: 'contract-management-specialist',
      name: {
        en: 'Contract Management Specialist',
        uz: 'Shartnomalarni boshqarish bo‘yicha mutaxassis',
        ru: 'Специалист по управлению контрактами',
      },
      signalTerms: ['contract administration', 'variation order'],
    },
    {
      slug: 'fidic-claims-specialist',
      name: {
        en: 'FIDIC / Claims Specialist',
        uz: 'FIDIC / Da’volar bo‘yicha mutaxassis',
        ru: 'Специалист по FIDIC / претензиям',
      },
      signalTerms: ['FIDIC Red Book', 'Yellow Book', 'DAB', 'DAAB', 'EOT claim'],
    },
    {
      slug: 'quantity-surveyor',
      name: {
        en: 'Quantity Surveyor / Cost Estimator',
        uz: 'Ish hajmlari muhandisi / Smetachi',
        ru: 'Инженер по объёмам работ / Сметчик',
      },
      signalTerms: ['BoQ', 'bill of quantities', 'cost estimate'],
    },
    {
      slug: 'bid-evaluation-expert',
      name: {
        en: 'Bid Evaluation Expert',
        uz: 'Takliflarni baholash bo‘yicha ekspert',
        ru: 'Эксперт по оценке тендерных предложений',
      },
      signalTerms: ['bid evaluation report', 'evaluation committee'],
    },
    {
      slug: 'supply-chain-logistics-specialist',
      name: {
        en: 'Supply Chain / Logistics Specialist',
        uz: 'Ta’minot zanjiri / Logistika mutaxassisi',
        ru: 'Специалист по цепочкам поставок / логистике',
      },
      signalTerms: ['customs clearance', 'Incoterms'],
    },
  ],
};
