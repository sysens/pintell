import type { LocaleMessages } from '../../types.js';
import type { expertCollectionsEn, expertProfileEn, expertRecordFieldsEn } from './expert.en.js';

export const expertProfileRu = {
  expert: {
    meta: {
      title: 'Профиль эксперта',
      description:
        'То, что вы заявляете о себе как эксперт; на этом основана каждая проверка соответствия.',
      lead: 'Каждая проверка соответствия для индивидуальных консультантов вычисляется по этому профилю. Оставляйте поле пустым, если не знаете ответа: пустое поле — это вопрос, а не «нет».',
    },
    basics: {
      title: 'О вас',
      name: 'Полное имя',
      nameRequired: 'Укажите полное имя.',
      kind: 'Тип аккаунта',
      country: 'Страна проживания',
      sectors: 'Отрасли, в которых вы работаете (до {max})',
      countries: 'Страны, где вы работали или можете работать (выбрано: {count})',
    },
    scalars: {
      title: 'Квалификация и статус',
      hint: 'Указывайте только то, что подтверждают резюме, дипломы и сертификаты.',
    },
    scalarField: {
      general_experience_years: 'Годы профессионального опыта',
      not_debarred: 'Не отстранён ни одним банком развития',
      academic_degree_level: 'Высшая полученная степень',
      nationality: 'Гражданство',
      professional_certification: 'Есть профессиональный сертификат',
      professional_license: 'Есть лицензия на практику',
      no_conflict_of_interest: 'Нет конфликта интересов с заказчиком',
    },
    degreeLevel: {
      none: 'Нет степени',
      bachelor: 'Бакалавр',
      master: 'Магистр',
      doctorate: 'Доктор (PhD)',
    },
    proficiency: {
      basic: 'Базовый',
      working: 'Рабочий',
      fluent: 'Свободный',
      native: 'Родной',
    },
    certificatesHint: 'Ваши профессиональные сертификаты и организации, которые их выдали.',
    consentBody:
      'Введённые здесь данные хранятся для вашего аккаунта и используются только для проверки тендеров. Другие пользователи их не видят. Операторы могут просмотреть их только для решения обращения в поддержку.',
  },
} satisfies LocaleMessages<typeof expertProfileEn>;

export const expertCollectionsRu = {
  languages: {
    title: 'Языки',
    hint: 'Языки, на которых вы можете работать, и уровень владения каждым.',
  },
  assignments: {
    title: 'Выполненные проекты',
    hint: 'Проекты, в которых вы участвовали сами: ваша роль, заказчик, годы и финансировал ли их МФИ.',
  },
  education: {
    title: 'Образование',
    hint: 'Ваши степени, специальность и учебное заведение.',
  },
} satisfies LocaleMessages<typeof expertCollectionsEn>;

export const expertRecordFieldsRu = {
  languages: { language: 'Язык', proficiency: 'Уровень' },
  assignments: {
    title: 'Проект',
    client: 'Заказчик',
    country: 'Страна',
    sector: 'Отрасль',
    role: 'Ваша роль',
    start_year: 'Год начала',
    end_year: 'Год окончания',
    funded_by_ifi: 'Финансирование МФИ',
  },
  education: {
    degree: 'Степень',
    field: 'Специальность',
    institution: 'Учебное заведение',
    year: 'Год получения',
  },
} satisfies LocaleMessages<typeof expertRecordFieldsEn>;
