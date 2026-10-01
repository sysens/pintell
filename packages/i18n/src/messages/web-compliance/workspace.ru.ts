import type { LocaleMessages } from '../../types.js';
import type { complianceWorkspaceEn } from './workspace.en.js';

export const complianceWorkspaceRu = {
  readFrom: {
    label: 'Прочитано из:',
    noneHeld: 'только текст объявления',
    noTor: 'Технического задания пока нет: требования ниже могут быть лишь их частью.',
    open: 'Открыть документ «{name}» в новой вкладке',
    openFailed: 'Не удалось открыть документ. Попробуйте ещё раз чуть позже.',
  },
  trace: {
    show: 'Показать расчёт',
    hide: 'Скрыть расчёт',
    label: 'Как получен вывод',
  },
  footer: {
    assessedAs: 'Оценено как {name}',
    coverage: 'Критерии с определённым ответом: {share}',
    disclaimer:
      'Здесь критерии, указанные в тендере, сравниваются с тем, что заявила ваша организация. Это не подача заявки и не замена чтению тендерной документации: соответствие определяет заказчик.',
  },
} as const satisfies LocaleMessages<typeof complianceWorkspaceEn>;
