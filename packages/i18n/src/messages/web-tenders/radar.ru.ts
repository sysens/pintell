import type { LocaleMessages } from '../../types.js';
import type { tenderRadarEn } from './radar.en.js';

export const tenderRadarRu = {
  radar: {
    title: 'Сигналы риска',
    description:
      'Это объявление, его контракт, история заказчика и состояние проекта проверены по правилам Банка и опубликованным фактам. Сигнал — вопрос, который стоит задать до подачи, а не доказательство нарушения.',
    pending:
      'Радар ещё не проверял это объявление. Проверка проходит в течение дня после поступления объявления в Pintell.',
    none: 'Сигналов нет: все проверки, которые удалось выполнить, ничего не нашли.',
    summary: 'Сигналы по уровням',
    columns: {
      level: 'Уровень',
      check: 'Проверка',
      found: 'Что найдено',
      basis: 'Основание',
    },
    scopeCount:
      '{count, plural, =0 {сигналов нет} one {# сигнал} few {# сигнала} many {# сигналов} other {# сигнала}}',
    evidence:
      '{count, plural, one {Исходный текст} few {Исходные тексты ({count})} many {Исходные тексты ({count})} other {Исходные тексты ({count})}}',
    openSource: 'Открыть источник',
    page: 'стр. {page}',
    clear:
      '{count, plural, one {# проверка ничего не нашла} few {# проверки ничего не нашли} many {# проверок ничего не нашли} other {# проверки ничего не нашли}}',
    notChecked:
      '{count, plural, one {# проверку не удалось выполнить} few {# проверки не удалось выполнить} many {# проверок не удалось выполнить} other {# проверки не удалось выполнить}}',
    more: '{count, plural, one {ещё # находка не показана} few {ещё # находки не показаны} many {ещё # находок не показано} other {ещё # находки не показаны}}',
    computed: 'Рассчитано {date}, версия правил {version}',
    compared: 'Сравнено объявлений проекта: {notices}, контрактов: {awards}',
    sanctionsAsOf: 'Список отстранённых от {date}',
    isr: 'Отчёт о реализации № {sequence} от {date}',
    millions: '{amount} млн долл. США',
    noValue: '—',
    period: 'с {from} по {until}',
    periodOpen: 'с {from}, бессрочно',
  },
} satisfies LocaleMessages<typeof tenderRadarEn>;
