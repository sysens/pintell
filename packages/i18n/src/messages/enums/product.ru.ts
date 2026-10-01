import type { LocaleMessages } from '../../types.js';
import type { productEnumsEn } from './product.en.js';

export const productEnumsRu = {
  contactPurpose: {
    submission: 'Заявки направлять сюда',
    enquiry: 'Вопросы',
    tor: 'Запросить техническое задание',
  },
  contactOrigin: {
    notice_fields: 'Контактные поля объявления',
    notice_body: 'Текст объявления',
    project_feed: 'Данные проекта',
    project_esrs: 'ESRS проекта',
  },
  torState: {
    link: 'Ссылка опубликована',
    email: 'Можно запросить по электронной почте',
    mention: 'Упомянуто, но без ссылки и адреса',
    none: 'Не упоминается',
  },
  noticeLinkKind: {
    tor: 'Техническое задание',
    bidding: 'Тендерная документация',
    other: 'Ссылка из объявления',
  },
  documentStage: {
    awaiting_upload: 'Ожидает загрузки',
    queued: 'В очереди',
    fetching: 'Скачивается',
    parsing: 'Читается текст',
    extracting: 'Читаются требования',
    indexing: 'Готовится к поиску',
    ready: 'Готов',
    failed: 'Ошибка',
  },
  extractionState: {
    none: 'Ещё не прочитано',
    queued: 'В очереди',
    running: 'Читается',
    done: 'Прочитано',
    failed: 'Ошибка',
  },
  requirementGroup: {
    eligibility: 'Право на участие',
    financial: 'Финансовые возможности',
    experience: 'Опыт',
    quality: 'Качество и квалификация',
    other: 'Прочие требования',
  },
  matchDimension: {
    sector: 'Отрасль',
    experience: 'Опыт',
    geography: 'География',
    financial: 'Финансовые возможности',
  },
  matchReason: {
    sector_match: 'Ваша отрасль совпадает',
    sector_related: 'Ваша отрасль смежная',
    sector_mismatch: 'Ваша отрасль не совпадает',
    sector_unknown: 'Отрасль не установлена',
    experience_contracts_met: 'Достаточно аналогичных контрактов',
    experience_contracts_short: 'Аналогичных контрактов меньше, чем требуется',
    experience_years_met: 'Достаточно лет опыта',
    experience_years_short: 'Лет опыта меньше, чем требуется',
    experience_unknown: 'Опыт не установлен',
    geography_country_match: 'Вы работали в этой стране',
    geography_region_match: 'Вы работали в этом регионе',
    geography_no_presence: 'Работы в этой стране или регионе пока нет',
    geography_unknown: 'География не установлена',
    financial_turnover_met: 'Оборот соответствует требованию',
    financial_turnover_short: 'Оборот ниже требуемого',
    financial_currency_mismatch: 'Суммы в разных валютах, курса обмена нет',
    financial_unknown: 'Финансовые возможности не установлены',
    eligibility_passed: 'Все обязательные требования выполнены',
    eligibility_failed: 'Обязательное требование не выполнено',
    eligibility_unknown: 'Обязательные требования ещё не установлены',
    no_requirements: 'Требования этого тендера ещё не прочитаны',
  },
  citationSourceType: {
    notice: 'Текст объявления',
    document: 'Документ',
    award: 'Присуждение контракта',
    record: 'Запись о тендере',
  },
  chatStage: {
    retrieving: 'Идёт поиск по архиву…',
    reading: 'Читаются источники…',
    writing: 'Пишется ответ…',
    degraded: 'Ответ только по совпадениям ключевых слов',
    empty: 'Ничего подходящего не найдено',
  },
  retrievalDegradedReason: {
    embeddings_unavailable:
      'Поиск по смыслу отключён, поэтому это совпадения по ключевым словам в текстах объявлений.',
    embeddings_failed:
      'Не удалось подготовить вопрос к поиску по смыслу, поэтому это совпадения по ключевым словам.',
    vector_search_failed:
      'Смысловой индекс недоступен, поэтому это совпадения по ключевым словам. Ничего не потеряно — индекс можно перестроить.',
    lexical_search_failed:
      'Поиск по ключевым словам не сработал, поэтому показаны только совпадения по смыслу.',
  },
  notificationKind: {
    saved_search_match: 'Новые тендеры по сохранённому поиску',
    deadline_reminder: 'Приближается срок подачи',
    document_ready: 'Документ обработан',
    document_failed: 'Документ не удалось обработать',
    organization_confirmed: 'Организация подтверждена',
    organization_rejected: 'Организация не одобрена',
    quota_warning: 'Месячный лимит заканчивается',
  },
  enrichStep: {
    classify: 'Классифицировать тендеры',
    parse_awards: 'Разобрать итоги контрактов',
    sync_projects: 'Обновить проекты',
    enrich_websites: 'Найти сайты победителей',
    enrich_team_leads: 'Найти руководителей проектов',
  },
} satisfies LocaleMessages<typeof productEnumsEn>;
