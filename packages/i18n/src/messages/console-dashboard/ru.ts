import type { Messages } from '../../canonical.js';

export const consoleDashboardRu = {
  title: 'Сводка',
  description:
    'Зеркало с первого взгляда: что хранится, насколько свежи данные и синхронизируется ли каждый источник.',
  stale: {
    title: 'Объявления устарели',
    body: 'Последняя синхронизация завершилась {minutes, plural, one {# минуту} few {# минуты} many {# минут} other {# минуты}} назад. Проверьте синхронизации и очереди.',
    never: 'Ни одна синхронизация ещё не завершилась. Проверьте синхронизации и очереди.',
  },
  stats: {
    total: 'Объявлений в базе',
    open: 'Приём заявок открыт',
    closingSoon: 'Закрываются в течение 7 дней',
    countries: 'Страны',
    range: 'Даты публикации',
    rangeValue: '{from} – {to}',
    undated:
      '{count, plural, one {# объявление} few {# объявления} many {# объявлений} other {# объявления}} без даты',
    lastSync: 'Последняя синхронизация',
    never: 'Никогда',
  },
  histogram: {
    title: 'Объявления по году публикации',
    description: 'Объявления в базе, у которых указана дата публикации, по годам.',
    year: 'Год',
    notices: 'Объявления',
    empty: 'Объявлений с датой пока нет.',
    bar: '{year}: {count, plural, one {# объявление} few {# объявления} many {# объявлений} other {# объявления}}',
    summary:
      '{years, plural, one {# год} few {# года} many {# лет} other {# года}} с {first} по {last}; больше всего в {peakYear} — {peakCount, plural, one {# объявление} few {# объявления} many {# объявлений} other {# объявления}}.',
  },
  facets: {
    countries: 'Основные страны',
    methods: 'Способы закупки',
    types: 'Типы объявлений',
    empty: 'Данных пока нет.',
    share: '{percent}% объявлений в базе',
  },
  syncHealth: {
    title: 'Состояние синхронизации',
    description:
      'Запуски по источникам за {hours, plural, one {# час} few {# часа} many {# часов} other {# часа}}.',
    source: 'Источник',
    lastRun: 'Последний запуск',
    lastSuccess: 'Последний успешный',
    runs: 'Запуски',
    failures: 'С ошибкой или частично',
    never: 'Никогда',
    allRuns: 'Все синхронизации',
    empty: 'Ни один источник ещё не запускался.',
  },
  archive: {
    title: 'Загрузка архива',
    description: 'Завершено частей: {completed} из {total}.',
    progress: 'Ход загрузки архива',
    stored: 'Хранится локально',
    upstream: 'Всего в источнике',
    walked: 'Пройдено строк',
    pending: 'Частей в ожидании',
    state: 'Состояние',
    complete: 'Завершена',
    importing: 'Идёт загрузка',
    disabled: 'Отключена',
    manage: 'Управление частями',
    unknown: 'Неизвестно',
  },
  organizations: {
    title: 'Организации',
    total: 'Зарегистрировано',
    pending: 'Ожидают проверки',
    confirmed: 'Подтверждены',
    rejected: 'Не одобрены',
    review: 'Проверить ожидающие',
    breakdown: 'Организации по статусу проверки',
    pendingCta:
      '{count, plural, one {# организация ждёт вашего решения} few {# организации ждут вашего решения} many {# организаций ждут вашего решения} other {# организации ждут вашего решения}}',
    pendingCtaBody: 'Участники смогут пользоваться Pintell, когда оператор подтвердит организацию.',
  },
} satisfies Messages<'consoleDashboard'>;
