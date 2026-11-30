import type { LocaleMessages } from '../../types.js';
import type { tenderOpportunityEn } from './opportunity.en.js';

export const tenderOpportunityRu = {
  apply: {
    portal: 'Подать предложение',
    portalList: 'Объявления банка',
    groupLabel: 'Собственные страницы банка об этом тендере',
    portalHint:
      'Ссылка открывает список объявлений банка, а не само объявление. Найдите там этот тендер по этому названию:',
    portalHintTitle:
      'Ссылка открывает список объявлений банка, а не само объявление. Найдите там этот тендер по названию:',
    email: 'Подать по электронной почте',
    emailLabel: 'Предложения направляются на',
    copyEmail: 'Скопировать адрес',
    copied: 'Скопировано',
    copyFailed: 'Не удалось скопировать. Выделите текст и скопируйте его вручную.',
    mailSubject: 'Предложение: {title}',
  },
  forecast: {
    badge: 'Прогноз · {kind}',
    upcoming:
      'Это прогноз, а не тендер, на который уже можно подать заявку: банк объявил закупку, но приём заявок ещё не открыт. Готовьтесь и следите за объявлением конкурса.',
    potential:
      'Это прогноз, а не тендер, на который уже можно подать заявку: закупка ожидается по проекту, который банк готовит. Конкурса пока нет.',
    notOpen: 'Приём заявок ещё не открыт',
  },
  facts: {
    budget: 'Бюджет',
    budgetEstimated: '{amount}, оценка',
    budgetMaximum: '{amount}, предел',
    deadline: 'Срок',
    deadlineAt: '{date}, {time}',
    deadlineZone: 'по времени: {zone}',
    projectCost: 'Стоимость проекта',
    published: 'Опубликовано',
    opens: 'Открывается',
    country: 'Страна',
    sectors: 'Отрасль',
    category: 'Категория',
    method: 'Метод закупки',
    engagement: 'Длительность',
    months: '{count, plural, one {# месяц} few {# месяца} many {# месяцев} other {# месяца}}',
    contractType: 'Тип контракта',
  },
  submission: {
    writeTo: 'Кому писать',
    writeToHint: 'Сотрудник, которого банк указал для переписки по этому тендеру.',
    copyTo: 'Копия',
    channel: 'Способ подачи',
    channelPortal: 'Портал банка',
    format: 'Формат подачи',
    language: 'Язык',
    clarificationDeadline: 'Вопросы принимаются до',
    proposalValidity: 'Предложение действительно до',
    eligibility: 'Кто может участвовать',
    nonMembersOpen: 'Фирмы и эксперты из любой страны',
    nonMembersClosed: 'Только фирмы и эксперты из стран — членов банка',
    personnel: 'Персонал может быть из',
    nationals: 'Национальные консультанты из',
  },
  scope: {
    objective: 'Цель',
    scope: 'Объём работ',
    outputs: 'Результаты и отчёты',
    expertise: 'Требуемая экспертиза',
    keywords: 'Ключевые слова',
    teaserNote:
      'Начало объявления в том виде, как оно опубликовано. Участники видят объём работ, требования и оценку полностью.',
  },
  compliance: {
    noticeLead: 'Что требует запрос на выражение заинтересованности или само объявление.',
    torLead: 'Что требует техническое задание.',
    torLeadWithRfp:
      'Что требует техническое задание, с учётом разделов запроса предложений как его части.',
    awaitingReview: 'Ожидает проверки',
    quote: 'Исходный текст',
    check: 'Проверить соответствие',
  },
  evaluation: {
    part: 'Раздел',
    criterion: 'Критерий',
    points: 'Макс. баллы',
    weight: 'Вес',
    minimum: 'Минимум',
    evidence: 'Подтверждение',
    total: 'Итого',
    pointsValue: '{points} б.',
    weightValue: '{weight}%',
    passThreshold:
      'Предложение рассматривается, если набирает не менее {points} технических баллов.',
    passThresholdOf:
      'Предложение рассматривается, если набирает не менее {points} из {total} технических баллов.',
    personnel: 'Как оценивается резюме каждого эксперта',
    aspect: 'Аспект',
  },
  experts: {
    position: 'Должность',
    count: 'Кол-во',
    countValue:
      '{count, plural, one {# эксперт} few {# эксперта} many {# экспертов} other {# эксперта}}',
    input: 'Объём',
    personMonths: '{count} чел.-мес.',
    teamLeader: 'Руководитель группы',
    qualifications: 'Минимальная квалификация',
    assessment: 'Оценка',
    basedIn: 'Место работы: {place}',
    nonKey: 'Неключевой',
    points: 'Баллы',
    pointsValue: '{count} балл.',
    experience: 'Опыт',
    generalYears: 'общий: {count, plural, one {# год} few {# года} many {# лет} other {# года}}',
    specificYears:
      'по специальности: {count, plural, one {# год} few {# года} many {# лет} other {# года}}',
    similarAssignments:
      '{count, plural, one {# схожий проект} few {# схожих проекта} many {# схожих проектов} other {# схожего проекта}}',
    similarEach:
      'не менее {years, plural, one {# года} few {# лет} many {# лет} other {# года}} на каждом',
    education: 'Образование',
    specificExperience: 'Профильный опыт',
    languages: 'Языки и регион',
    summary:
      '{positions, plural, one {# должность} few {# должности} many {# должностей} other {# должности}}',
    summaryMonths:
      '{positions, plural, one {# должность} few {# должности} many {# должностей} other {# должности}}, всего {months} чел.-мес.',
  },
  cost: {
    item: 'Статья',
    amount: 'Сумма, {currency}',
    competitive: 'Конкурентная часть: цену предлагает участник',
    fixed: 'Установлено банком: резервные суммы и непредвиденные расходы',
    subtotal: 'Промежуточный итог',
    total: 'Итого',
  },
  provenance: {
    source_form: 'Из формы банка',
    source_formHint: 'Взято из структурированной формы, которую банк публикует вместе с тендером.',
    extracted: 'Прочитано ИИ',
    extractedHint:
      'Прочитано ИИ из документов тендера, исходная цитата сохранена. Сверьте с документами.',
  },
  original: {
    show: 'Показать исходный текст банка',
    hint: 'В том виде, как его опубликовал банк; разделы выше прочитаны из него.',
  },
} as const satisfies LocaleMessages<typeof tenderOpportunityEn>;
