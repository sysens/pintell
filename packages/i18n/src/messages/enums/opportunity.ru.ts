import type { LocaleMessages } from '../../types.js';
import type { opportunityEnumsEn } from './opportunity.en.js';

export const opportunityEnumsRu = {
  opportunityKind: {
    current: 'Приём заявок открыт',
    upcoming: 'Объявлено, приём ещё не начат',
    potential: 'Ожидается по плану проекта',
  },
  opportunityKindShort: {
    current: 'Открыт',
    upcoming: 'Объявлен',
    potential: 'В плане проекта',
  },
  sector: {
    agriculture: 'Сельское хозяйство и природные ресурсы',
    education: 'Образование',
    energy: 'Энергетика',
    environment: 'Окружающая среда и климат',
    finance: 'Финансы',
    health: 'Здравоохранение',
    social_protection: 'Социальная защита',
    industry_trade: 'Промышленность и торговля',
    ict: 'Информационно-коммуникационные технологии',
    public_administration: 'Государственное управление',
    transport: 'Транспорт',
    water_urban: 'Водоснабжение и городские услуги',
    multisector: 'Многоотраслевые проекты',
  },
  budgetType: { estimated: 'Ориентировочный бюджет', maximum: 'Максимальный бюджет (предел)' },
  expertOrigin: { international: 'Международный', national: 'Национальный' },
  evaluationPart: {
    firm_experience: 'Квалификация и опыт фирмы',
    approach: 'Подход и методология',
    personnel: 'Персонал',
    other: 'Прочее',
  },
  personnelAspect: {
    general_qualifications: 'Общая квалификация',
    project_experience: 'Опыт по профилю проекта',
    country_experience: 'Опыт работы в стране или регионе',
    organization_experience: 'Опыт работы в международных фирмах или организациях',
  },
  factOrigin: {
    source_form: 'Из официальной формы банка',
    extracted: 'Извлечено из документов',
  },
  tenderView: {
    forecasting: 'Прогноз закупок',
    job_board: 'Вакансии для консультантов',
  },
  positionAssessment: {
    scored: 'Оценивается в баллах',
    pass_fail: 'Соответствует / не соответствует',
  },
} satisfies LocaleMessages<typeof opportunityEnumsEn>;
