import type { LocaleMessages } from '../../types.js';
import type { ingestionMirrorEn } from './mirror.en.js';

export const ingestionMirrorRu = {
  mirror: {
    title: 'Зеркало IFI Aggregator',
    description:
      'Лента изменений, которая заменяет синхронизации банков: где Pintell в ней находится и, в теневом режиме, где лента и сохранённые записи расходятся.',
    mode: {
      label: 'Режим',
      off: 'Выключено',
      shadow: 'Теневой: сравнивается, не записывается',
      write: 'Запись: применяется к таблицам',
    },
    seq: {
      label: 'Применённый номер',
      none: 'Пока нет',
      announced: 'Последний объявленный: {seq}',
    },
    lag: {
      label: 'Отставание, не больше',
      none: 'Ещё не догнали',
      hint: 'Всё, что старше, уже применено',
    },
    lastRun: {
      label: 'Последнее чтение',
      none: 'Чтений ещё не было',
      caught_up: 'Догнали',
      partial: 'Остановлено по лимиту времени',
      failed: 'Ошибка',
      detail: '{events} событий, {applied} применено, {compared} сравнено',
      error: 'Причина: {error}',
    },
    seeding: 'Повторное заполнение из списков ({phase}) с {since}, начато {started}.',
    seedingAll: 'Повторное заполнение всех списков ({phase}), начато {started}.',
    discrepancies: {
      title: 'Открытые расхождения',
      none: 'Во всём сравненном лента и сохранённые записи совпадают.',
      total: 'открыто: {count}',
      field: '{entity} · {field}',
      sample: '{entity} {id} · {field}: {local} → {feed}',
      empty: '(пусто)',
    },
  },
} satisfies LocaleMessages<typeof ingestionMirrorEn>;
