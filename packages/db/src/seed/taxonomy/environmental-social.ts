import type { ExpertFamilySeed } from '../types.js';

export const ENVIRONMENTAL_AND_SOCIAL: ExpertFamilySeed = {
  slug: 'environmental-and-social',
  name: {
    en: 'Environmental and social (safeguards)',
    uz: 'Ekologik va ijtimoiy masalalar (himoya choralari)',
    ru: 'Экологические и социальные вопросы (защитные меры)',
  },
  roles: [
    {
      slug: 'es-safeguards-specialist',
      name: {
        en: 'E&S Safeguards Specialist',
        uz: 'Ekologik va ijtimoiy himoya choralari mutaxassisi',
        ru: 'Специалист по экологическим и социальным защитным мерам',
      },
      signalTerms: ['ESS1-ESS10', 'ESF', 'IFC Performance Standards', 'ADB SPS 2009'],
    },
    {
      slug: 'esia-specialist',
      name: {
        en: 'ESIA / EIA Specialist',
        uz: 'Atrof-muhit va ijtimoiy ta’sirni baholash (ESIA / EIA) mutaxassisi',
        ru: 'Специалист по ОВОСС / ОВОС',
      },
      signalTerms: ['ESIA', 'scoping report', 'baseline survey'],
    },
    {
      slug: 'esmp-specialist',
      name: {
        en: 'ESMP / ESMS Specialist',
        uz: 'Ekologik va ijtimoiy boshqaruv rejasi / tizimi (ESMP / ESMS) mutaxassisi',
        ru: 'Специалист по планам и системам экологического и социального управления (ESMP / ESMS)',
      },
      signalTerms: ['ESMP', 'management system', 'corrective action plan'],
    },
    {
      slug: 'resettlement-specialist',
      name: {
        en: 'Resettlement / Land Acquisition Specialist',
        uz: 'Ko‘chirish / Yer uchastkalarini olib qo‘yish bo‘yicha mutaxassis',
        ru: 'Специалист по переселению / изъятию земель',
      },
      signalTerms: [
        'RAP',
        'LARP',
        'involuntary resettlement',
        'cut-off date',
        'entitlement matrix',
      ],
    },
    {
      slug: 'social-development-specialist',
      name: {
        en: 'Social Development Specialist',
        uz: 'Ijtimoiy rivojlanish mutaxassisi',
        ru: 'Специалист по социальному развитию',
      },
      signalTerms: ['social assessment', 'vulnerable groups'],
    },
    {
      slug: 'gender-specialist',
      name: {
        en: 'Gender Specialist',
        uz: 'Gender masalalari bo‘yicha mutaxassis',
        ru: 'Специалист по гендерным вопросам',
      },
      signalTerms: ['GAP', 'gender action plan', 'gender-based violence', 'SEA/SH'],
    },
    {
      slug: 'stakeholder-engagement-specialist',
      name: {
        en: 'Stakeholder Engagement / GRM Specialist',
        uz: 'Manfaatdor tomonlar bilan ishlash / Shikoyatlarni ko‘rib chiqish mexanizmi (GRM) mutaxassisi',
        ru: 'Специалист по взаимодействию с заинтересованными сторонами / механизму рассмотрения жалоб (GRM)',
      },
      signalTerms: ['SEP', 'grievance redress mechanism', 'public consultation'],
    },
    {
      slug: 'indigenous-peoples-specialist',
      name: {
        en: 'Indigenous Peoples Specialist',
        uz: 'Tub xalqlar masalalari bo‘yicha mutaxassis',
        ru: 'Специалист по вопросам коренных народов',
      },
      signalTerms: ['ESS7', 'FPIC', 'indigenous peoples plan'],
    },
    {
      slug: 'ohs-hse-specialist',
      name: {
        en: 'OHS / HSE Specialist',
        uz: 'Mehnat muhofazasi va xavfsizlik texnikasi (OHS / HSE) mutaxassisi',
        ru: 'Специалист по охране труда и технике безопасности (OHS / HSE)',
      },
      signalTerms: ['occupational health and safety', 'EHS Guidelines'],
    },
    {
      slug: 'biodiversity-specialist',
      name: {
        en: 'Biodiversity / Ecology Specialist',
        uz: 'Biologik xilma-xillik / Ekologiya mutaxassisi',
        ru: 'Специалист по биоразнообразию / экологии',
      },
      signalTerms: ['critical habitat', 'biodiversity action plan'],
    },
    {
      slug: 'climate-change-specialist',
      name: {
        en: 'Climate Change / Resilience Specialist',
        uz: 'Iqlim o‘zgarishi / Iqlimga moslashuvchanlik mutaxassisi',
        ru: 'Специалист по изменению климата / климатической устойчивости',
      },
      signalTerms: ['climate risk screening', 'adaptation', 'GHG', 'Paris alignment'],
    },
    {
      slug: 'labour-specialist',
      name: {
        en: 'Labour / Working Conditions Specialist',
        uz: 'Mehnat munosabatlari / Mehnat sharoitlari bo‘yicha mutaxassis',
        ru: 'Специалист по трудовым вопросам / условиям труда',
      },
      signalTerms: ['ESS2', 'labour management procedures'],
    },
  ],
};
