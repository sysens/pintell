import type { LocaleMessages } from '../../types.js';
import type { vendorProfileEn } from './vendor-profile.en.js';

export const vendorProfileRu = {
  vendorProfile: {
    title: 'Заявленный профиль',
    description:
      'Что организация заявила о себе на сайте; проверки соответствия считаются по этим данным. Изменить их может только поставщик.',
    notSaved: 'Организация ещё не сохранила профиль, поэтому ничего не заявлено.',
    declared:
      'Заявлено значений: {values} из {valueTotal}; типов записей: {collections} из {collectionTotal}',
    saved: 'Последнее сохранение',
    savedBy: '{time}, {name}',
    consented: 'Согласие на хранение',
    notConsented: 'Ещё нет',
    kind: 'Тип организации',
    country: 'Страна регистрации',
    sectors: 'Отрасли',
    countries: 'Страны работы',
    noneChosen: 'Не выбраны',
    scalars: 'Финансовое и правовое положение',
    otherValues: 'Другие заявленные значения',
    undeclared: 'Не заявлено',
    declaredNone: 'Заявлено: нет',
    records: '{count, plural, one {# запись} few {# записи} many {# записей} other {# записи}}',
    money: '{amount} {currency}',
    yes: 'Да',
    no: 'Нет',
    collection: {
      contracts: 'Выполненные контракты',
      experts: 'Ключевые эксперты',
      certificates: 'Сертификаты',
      equipment: 'Оборудование',
      languages: 'Языки',
      assignments: 'Выполненные проекты',
      education: 'Образование',
    },
    recordField: {
      contracts: {
        description: 'Описание',
        client: 'Заказчик',
        country: 'Страна',
        sector: 'Отрасль',
        value: 'Стоимость контракта',
        completed_year: 'Год завершения',
        successfully_completed: 'Успешно завершён',
        funded_by_ifi: 'Финансировался МФИ',
      },
      experts: {
        name: 'Имя',
        role: 'Роль',
        years_experience: 'Лет опыта',
        degree: 'Степень',
      },
      certificates: {
        name: 'Сертификат',
        issuer: 'Кем выдан',
        issued_year: 'Год выдачи',
        valid_until_year: 'Действует до (год)',
      },
      equipment: {
        name: 'Наименование',
        quantity: 'Количество',
        owned: 'В собственности (не в аренде)',
      },
      languages: { language: 'Язык', proficiency: 'Уровень' },
      assignments: {
        title: 'Проект',
        client: 'Заказчик',
        country: 'Страна',
        sector: 'Отрасль',
        role: 'Роль',
        start_year: 'Год начала',
        end_year: 'Год окончания',
        funded_by_ifi: 'Финансировался МФИ',
      },
      education: {
        degree: 'Степень',
        field: 'Специальность',
        institution: 'Учебное заведение',
        year: 'Год получения',
      },
    },
    expertTitle: 'Заявленный профиль эксперта',
    expertDescription:
      'То, что эксперт заявляет о себе на сайте; по этим данным вычисляются проверки соответствия для индивидуальных заданий. Изменить их может только сам эксперт.',
    expertScalars: 'Квалификация и статус',
    scalarField: {
      academic_degree_level: 'Высшая степень (0 нет, 1 бакалавр, 2 магистр, 3 доктор)',
      professional_certification: 'Профессиональный сертификат',
    },
  },
} satisfies LocaleMessages<typeof vendorProfileEn>;
