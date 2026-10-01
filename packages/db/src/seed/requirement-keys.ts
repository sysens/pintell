import { CANONICAL_REQUIREMENT_KEYS, type CanonicalRequirementKey } from '@pintell/contracts';

import type { requirementKeys } from '../schema/compliance-runs.js';

interface RequirementKeySeed {
  en: string;
  uz: string;
  ru: string;
  description: string;
}

/**
 * Labels for every canonical requirement key. A Record over the contracts
 * union, so adding a key to CANONICAL_REQUIREMENT_KEYS fails to compile until
 * it is labelled here in all three languages.
 */
export const REQUIREMENT_KEY_LABELS: Readonly<Record<CanonicalRequirementKey, RequirementKeySeed>> =
  {
    annual_turnover_avg: {
      en: 'Average annual turnover',
      uz: 'O‘rtacha yillik aylanma',
      ru: 'Средний годовой оборот',
      description: 'Average annual turnover over the period the tender states.',
    },
    liquid_assets: {
      en: 'Liquid assets',
      uz: 'Likvid aktivlar',
      ru: 'Ликвидные активы',
      description: 'Liquid assets or working capital available for the contract.',
    },
    financial_resources_access: {
      en: 'Access to financial resources',
      uz: 'Moliyaviy resurslardan foydalanish imkoniyati',
      ru: 'Доступ к финансовым ресурсам',
      description: 'Access to credit lines or other financial resources.',
    },
    audited_financial_statements_years: {
      en: 'Audited financial statements (years)',
      uz: 'Audit qilingan moliyaviy hisobotlar (yillar soni)',
      ru: 'Аудированная финансовая отчётность (число лет)',
      description: 'Number of years of audited financial statements to submit.',
    },
    bid_security: {
      en: 'Bid security',
      uz: 'Taklif ta’minoti',
      ru: 'Обеспечение тендерного предложения',
      description: 'Bid security or bid-securing declaration required with the bid.',
    },
    general_experience_years: {
      en: 'General experience (years)',
      uz: 'Umumiy tajriba (yillar)',
      ru: 'Общий опыт (лет)',
      description: 'Years of general experience in the relevant field.',
    },
    similar_contracts_count: {
      en: 'Similar contracts completed',
      uz: 'Bajarilgan o‘xshash shartnomalar',
      ru: 'Выполненные аналогичные контракты',
      description:
        'Number of similar contracts completed, usually within a period and above a value.',
    },
    specific_experience: {
      en: 'Specific experience',
      uz: 'Maxsus tajriba',
      ru: 'Специальный опыт',
      description: 'Experience in the specific activity or sector the tender names.',
    },
    key_experts: {
      en: 'Key experts',
      uz: 'Asosiy ekspertlar',
      ru: 'Ключевые эксперты',
      description: 'Qualifications the key experts fielded by the bidder must hold.',
    },
    equipment: {
      en: 'Equipment',
      uz: 'Uskunalar',
      ru: 'Оборудование',
      description: 'Equipment the bidder must own or have access to.',
    },
    legal_registration: {
      en: 'Legal registration',
      uz: 'Yuridik shaxs sifatida ro‘yxatdan o‘tganlik',
      ru: 'Регистрация юридического лица',
      description: 'Registration as a legal entity.',
    },
    nationality_eligibility: {
      en: 'Nationality eligibility',
      uz: 'Mamlakat bo‘yicha muvofiqlik',
      ru: 'Соответствие требованиям по стране происхождения',
      description: "Eligibility of the bidder's country under the financier's rules.",
    },
    not_debarred: {
      en: 'Not debarred',
      uz: 'Xaridlardan chetlatilmaganlik',
      ru: 'Отсутствие отстранения от участия в закупках',
      description: 'Not debarred or suspended by the financier.',
    },
    no_conflict_of_interest: {
      en: 'No conflict of interest',
      uz: 'Manfaatlar to‘qnashuvi yo‘qligi',
      ru: 'Отсутствие конфликта интересов',
      description: 'No conflict of interest with the client or the assignment.',
    },
    pending_litigation: {
      en: 'Pending litigation',
      uz: 'Ko‘rib chiqilayotgan sud nizolari',
      ru: 'Незавершённые судебные разбирательства',
      description: "Pending litigation, often capped as a share of the bidder's net worth.",
    },
    historical_non_performance: {
      en: 'History of non-performance',
      uz: 'Shartnomalarni bajarmaslik tarixi',
      ru: 'История неисполнения контрактов',
      description: 'Contracts not performed or terminated for default in a stated period.',
    },
    manufacturer_authorization: {
      en: "Manufacturer's authorization",
      uz: 'Ishlab chiqaruvchining vakolatnomasi',
      ru: 'Авторизация производителя',
      description: 'Authorization from the manufacturer of the goods offered.',
    },
    local_presence: {
      en: 'Local presence',
      uz: 'Mamlakatda vakolatxona mavjudligi',
      ru: 'Местное присутствие',
      description: 'Office, representative or partner in the country of the assignment.',
    },
    quality_certification: {
      en: 'Quality management certification',
      uz: 'Sifat menejmenti tizimi sertifikati',
      ru: 'Сертификат системы менеджмента качества',
      description: 'ISO 9001 or an equivalent quality management certificate.',
    },
    environmental_certification: {
      en: 'Environmental management certification',
      uz: 'Ekologik menejment tizimi sertifikati',
      ru: 'Сертификат системы экологического менеджмента',
      description: 'ISO 14001 or an equivalent environmental management certificate.',
    },
    professional_license: {
      en: 'Professional license',
      uz: 'Kasbiy litsenziya',
      ru: 'Профессиональная лицензия',
      description: 'Licence or permit required to perform the work.',
    },
    academic_degree: {
      en: 'Academic degree',
      uz: 'Akademik daraja',
      ru: 'Академическая степень',
      description: 'University degree, and field of study, the tender requires.',
    },
    language_proficiency: {
      en: 'Language proficiency',
      uz: 'Tilni bilish darajasi',
      ru: 'Владение языком',
      description: 'Command of a language the tender requires.',
    },
  };

export type RequirementKeyRow = typeof requirementKeys.$inferInsert;

/** One row per canonical key, in the contracts order. */
export function requirementKeyRows(): RequirementKeyRow[] {
  return CANONICAL_REQUIREMENT_KEYS.map((key) => {
    const labels = REQUIREMENT_KEY_LABELS[key];
    return {
      key,
      labelEn: labels.en,
      labelUz: labels.uz,
      labelRu: labels.ru,
      description: labels.description,
      isCanonical: true,
    };
  });
}
