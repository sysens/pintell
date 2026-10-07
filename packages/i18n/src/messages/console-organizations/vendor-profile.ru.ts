import type { LocaleMessages } from '../../types.js';
import { profileRecordLabelsRu, profileScalarLabelsRu } from '../profile-fields/ru.js';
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
    otherValues: 'Другие заявленные значения',
    undeclared: 'Не заявлено',
    declaredNone: 'Заявлено: нет',
    records: '{count, plural, one {# запись} few {# записи} many {# записей} other {# записи}}',
    documents:
      '{count, plural, one {# подтверждающий документ} few {# подтверждающих документа} many {# подтверждающих документов} other {# подтверждающего документа}}',
    money: '{amount} {currency}',
    yes: 'Да',
    no: 'Нет',
    collection: {
      contracts: 'Проекты',
      turnover: 'Годовой оборот',
      registrations: 'Регистрации',
      staff: 'Персонал по специальностям',
      experts: 'Ключевые эксперты',
      certificates: 'Сертификаты',
      equipment: 'Оборудование',
      conflict_sources: 'Возможный конфликт интересов',
      languages: 'Языки',
      assignments: 'Выполненные проекты',
      education: 'Образование',
    },
    recordField: {
      ...profileRecordLabelsRu,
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
      ...profileScalarLabelsRu,
      academic_degree_level: 'Высшая степень (0 нет, 1 бакалавр, 2 магистр, 3 доктор)',
      professional_certification: 'Профессиональный сертификат',
      nationality: 'Гражданство',
    },
  },
} satisfies LocaleMessages<typeof vendorProfileEn>;
