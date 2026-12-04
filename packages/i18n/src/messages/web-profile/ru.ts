import type { Messages } from '../../canonical.js';
import { profileRecordLabelsRu, profileScalarLabelsRu } from '../profile-fields/ru.js';
import { evidenceProfileRu } from './evidence.ru.js';
import { expertCollectionsRu, expertProfileRu, expertRecordFieldsRu } from './expert.ru.js';
import { partnerScreeningProfileRu } from './partner-screening.ru.js';
import { partnersProfileRu } from './partners.ru.js';
import { companyCollectionsRu, profileSectionsRu } from './sections.ru.js';

export const webProfileRu = {
  meta: {
    title: 'Профиль компании',
    description:
      'То, что ваша организация заявляет о себе; на этом основана каждая проверка соответствия.',
    lead: 'Каждая проверка соответствия вычисляется по этому профилю. Оставляйте поле пустым, если не знаете ответа: пустое поле — это вопрос, а не «нет».',
  },
  readOnly:
    'Изменять профиль может только администратор вашей организации. Здесь его можно просмотреть.',
  saved: 'Профиль сохранён.',
  unsaved: 'Есть несохранённые изменения.',
  basics: {
    title: 'Организация',
    name: 'Название',
    nameRequired: 'Укажите название организации.',
    kind: 'Тип организации',
    kindPlaceholder: 'Выберите тип',
    kindRequired: 'Выберите тип организации.',
    country: 'Страна регистрации',
    countryPlaceholder: 'Не указана',
    sectors: 'Категории тендеров, в которых вы работаете (до {max})',
    countries: 'Страны, где вы работали или можете работать (выбрано: {count})',
    countriesFilter: 'Найти страну',
  },
  ...profileSectionsRu,
  scalarField: profileScalarLabelsRu,
  field: {
    amountPlaceholder: 'Сумма',
    currency: 'Валюта поля «{field}»',
    currencyPlaceholder: 'Валюта',
    issue: {
      amount: 'Введите сумму цифрами, не более двух знаков после точки (например, 2500000).',
      currency: 'Выберите валюту этой суммы.',
      number: 'Введите число цифрами.',
      year: 'Введите год из четырёх цифр.',
      flag: 'Выберите «да», «нет» или «без ответа».',
      date: 'Введите дату в формате ГГГГ-ММ-ДД.',
      code: 'Выберите значение из списка.',
      unknown_code: 'Выберите значение из списка: свободный текст нельзя сопоставить с критерием.',
      unknown_evidence: 'Выбранный документ больше не хранится. Выберите другой.',
      duplicate_contract: 'Этот номер контракта уже указан в другом проекте.',
      wrong_type: 'Значение не того типа, который ожидает поле; введите его заново.',
    },
    notDeclared: 'Не указано',
    listHint: 'По одному значению в строке.',
    chosen:
      '{count, plural, =0 {Ничего не выбрано} one {Выбрано: #} few {Выбрано: #} many {Выбрано: #} other {Выбрано: #}}',
    filter: 'Найти в списке',
  },
  collections: {
    stateLegend: 'Что вы заявляете: {collection}',
    state: {
      undeclared: 'Ещё не заявлено',
      none: 'У нас нет',
      rows: 'У нас есть',
    },
    rowsRequired: 'Добавьте хотя бы одну запись или выберите «У нас нет».',
    row: 'Запись {number}',
    removeRow: 'Удалить запись {number}',
    addRow: 'Добавить запись',
    ...companyCollectionsRu,
    ...expertCollectionsRu,
  },
  recordField: {
    ...profileRecordLabelsRu,
    ...expertRecordFieldsRu,
  },
  consent: {
    title: 'Перед первым сохранением',
    body: 'Введённые здесь данные хранятся для вашей организации и используются только для проверки тендеров. Другие поставщики их никогда не видят. Операторы могут просмотреть их только для решения обращения в поддержку.',
    accept: 'Согласен, сохранить',
  },
  guard: {
    title: 'Уйти без сохранения?',
    body: 'Изменения профиля не сохранены и будут потеряны.',
    stay: 'Остаться и сохранить',
    leave: 'Уйти без сохранения',
  },
  allSaved: 'Все изменения сохранены.',
  discard: 'Отменить изменения',
  ...evidenceProfileRu,
  ...partnersProfileRu,
  ...partnerScreeningProfileRu,
  ...expertProfileRu,
  nav: {
    label: 'Разделы профиля',
    declared: 'Указано {declared} из {total}',
    records: '{count, plural, one {# запись} few {# записи} many {# записей} other {# записи}}',
    sections: 'Заполнено разделов: {done} из {total}',
    documents:
      '{count, plural, =0 {Документов пока нет} one {# документ} few {# документа} many {# документов} other {# документа}}',
  },
} as const satisfies Messages<'webProfile'>;
