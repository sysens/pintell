import type { LocaleMessages } from '../../types.js';
import type { decisionEnumsEn } from './decision.en.js';

export const decisionEnumsRu = {
  gateKind: {
    bidder_kind: 'Кто может участвовать',
    deadline: 'Срок подачи',
    eligibility: 'Допустимая страна',
    registration: 'Регистрация в системе банка',
    language: 'Язык заявки',
    debarment: 'Отстранение от закупок',
    jv_rules: 'Правила для СП',
  },
  recommendation: {
    submit: 'Подавайте EOI',
    complete_profile: 'Сначала дополните профиль',
    clarify: 'Перед подачей уточните у заказчика',
    consider_jv: 'Не подавайте в одиночку: рассмотрите СП',
    do_not_submit: 'Не подавайте',
    closed: 'Срок подачи истёк',
  },
  requirementTier: {
    gate: 'Отсекающий критерий',
    minimum: 'Минимальный критерий',
    graded: 'Оцениваемый критерий',
    strategic: 'Правило подачи',
  },
  ambiguityFlag: {
    value_basis_unclear: 'Неясно: стоимость договора или проекта',
    jv_application_unclear: 'Неясно: для каждого участника СП или совместно',
    period_unclear: 'Неясен период опыта',
    role_unclear: 'Неясна требуемая роль фирмы',
    scope_unclear: 'Неясно, что считается схожей работой',
    threshold_unclear: 'Неясен порог',
    currency_unclear: 'Неясна валюта',
    versions_conflict: 'Языковые версии расходятся',
  },
  jvEvaluation: {
    combined: 'Опыт участников суммируется',
    each_member: 'Каждый участник отдельно',
    lead_only: 'Только ведущий участник',
  },
} satisfies LocaleMessages<typeof decisionEnumsEn>;
