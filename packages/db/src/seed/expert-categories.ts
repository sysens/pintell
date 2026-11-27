import type { expertCategories } from '../schema/experts.js';
import { ADVISORY_ROLE_SEATS } from './expert-role-seats-advisory.js';
import { WORKS_ROLE_SEATS } from './expert-role-seats-works.js';
import type { LocalizedName } from './types.js';

interface CategorySeed {
  slug: string;
  name: LocalizedName;
}

/**
 * The seats an expert is added under: the fifteen the business listed first
 * (legacy migration experts/0011_seed_expert_categories), in their listed
 * order, then the roles of its key-expert list that had no seat. Every seat
 * the matching rules can name (domain `RULED_SEATS`) is seeded here, and a
 * seed never touches a category an operator already has.
 */
export const EXPERT_CATEGORIES: readonly CategorySeed[] = [
  {
    slug: 'team-leader-project-manager',
    name: {
      en: 'Team Leader / Project Manager',
      uz: 'Jamoa rahbari / Loyiha menejeri',
      ru: 'Руководитель группы / Менеджер проекта',
    },
  },
  {
    slug: 'architect-design-architect',
    name: {
      en: 'Architect / Design Architect',
      uz: 'Arxitektor / Loyihachi arxitektor',
      ru: 'Архитектор / Архитектор-проектировщик',
    },
  },
  {
    slug: 'resident-engineer-structural-engineer',
    name: {
      en: 'Resident Engineer / Structural Engineer',
      uz: 'Rezident muhandis / Konstruktor muhandis',
      ru: 'Инженер-резидент / Инженер-конструктор',
    },
  },
  {
    slug: 'mep-engineer',
    name: {
      en: 'MEP Engineer',
      uz: 'Muhandislik tizimlari (MEP) muhandisi',
      ru: 'Инженер по инженерным системам (MEP)',
    },
  },
  {
    slug: 'geotechnical-engineer',
    name: {
      en: 'Geotechnical Engineer',
      uz: 'Geotexnik muhandis',
      ru: 'Инженер-геотехник',
    },
  },
  {
    slug: 'quantity-surveyor-cost-engineer',
    name: {
      en: 'Quantity Surveyor / Cost Engineer',
      uz: 'Ish hajmlari muhandisi / Smeta muhandisi',
      ru: 'Инженер по объёмам работ / Инженер-сметчик',
    },
  },
  {
    slug: 'planning-scheduling-engineer',
    name: {
      en: 'Planning / Scheduling Engineer',
      uz: 'Rejalashtirish / Ish jadvali muhandisi',
      ru: 'Инженер по планированию / календарным графикам',
    },
  },
  {
    slug: 'qa-qc-expert',
    name: {
      en: 'QA/QC Expert',
      uz: 'Sifatni ta’minlash va nazorat qilish (QA/QC) eksperti',
      ru: 'Эксперт по обеспечению и контролю качества (QA/QC)',
    },
  },
  {
    slug: 'hse-specialist',
    name: {
      en: 'HSE Specialist',
      uz: 'Mehnat muhofazasi, texnika va ekologik xavfsizlik (HSE) mutaxassisi',
      ru: 'Специалист по охране труда, промышленной и экологической безопасности (HSE)',
    },
  },
  {
    slug: 'procurement-contract-specialist-fidic',
    name: {
      en: 'Procurement / Contract Specialist (FIDIC)',
      uz: 'Xaridlar / Shartnomalar bo‘yicha mutaxassis (FIDIC)',
      ru: 'Специалист по закупкам / контрактам (FIDIC)',
    },
  },
  {
    slug: 'environmental-social-expert',
    name: {
      en: 'E&S (Environmental and Social) Expert',
      uz: 'Ekologik va ijtimoiy masalalar (E&S) bo‘yicha ekspert',
      ru: 'Эксперт по экологическим и социальным вопросам (E&S)',
    },
  },
  {
    slug: 'gender-social-development-specialist',
    name: {
      en: 'Gender / Social Development Specialist',
      uz: 'Gender / Ijtimoiy rivojlanish mutaxassisi',
      ru: 'Специалист по гендерным вопросам / социальному развитию',
    },
  },
  {
    slug: 'climate-resilience-specialist',
    name: {
      en: 'Climate Resilience Specialist',
      uz: 'Iqlimga moslashuvchanlik mutaxassisi',
      ru: 'Специалист по климатической устойчивости',
    },
  },
  {
    slug: 'edge-expert-green-building',
    name: {
      en: 'EDGE Expert / Green Building',
      uz: 'EDGE eksperti / Yashil qurilish',
      ru: 'Эксперт EDGE / Зелёное строительство',
    },
  },
  {
    slug: 'fire-life-safety-engineer',
    name: {
      en: 'Fire & Life Safety Engineer',
      uz: 'Yong‘in va hayot xavfsizligi muhandisi',
      ru: 'Инженер по пожарной безопасности и безопасности людей',
    },
  },
  ...WORKS_ROLE_SEATS,
  ...ADVISORY_ROLE_SEATS,
];

export type ExpertCategoryRow = typeof expertCategories.$inferInsert;

/** Positions step by ten, as legacy seeded them, so an operator can slot a category between two. */
export function expertCategoryRows(): ExpertCategoryRow[] {
  return EXPERT_CATEGORIES.map((category, index) => ({
    slug: category.slug,
    nameEn: category.name.en,
    nameUz: category.name.uz,
    nameRu: category.name.ru,
    position: (index + 1) * 10,
  }));
}
