import type { Messages } from '../../canonical.js';

export const webOrganizationRu = {
  title: 'Организация',
  lead: 'Участники, приглашения и роли вашей организации, статус подтверждения и лимит этого периода.',
  members: 'Участники и приглашения',
  status: {
    title: 'Статус организации',
    status: 'Статус',
    plan: 'Тариф',
    role: 'Ваша роль',
    kind: 'Тип',
    kindUnknown: 'Не указан',
    since: 'Зарегистрирована',
  },
  usage: {
    title: 'Использование в этом периоде',
    unavailable: 'Данные об использовании сейчас недоступны.',
    unlimited: 'Использовано токенов: {used}; у вашей организации нет месячного лимита.',
    used: 'Использовано {used} из {limit} токенов',
    remaining: 'Осталось {remaining}; {reserved} зарезервировано под пишущиеся ответы.',
    resets: 'Лимит обновится {date}.',
    byMember: 'По участникам',
    unnamed: 'Участник без имени',
    memberLine:
      '{requests, plural, one {# запрос} few {# запроса} many {# запросов} other {# запроса}} · токенов: {tokens}',
    history: 'Прошлые периоды',
    period: 'Период',
    requests: 'Запросы',
    tokens: 'Токены',
  },
  eyebrow: 'Рабочее пространство',
  planBadge: 'Тариф «{plan}»',
  roleLine: 'Ваша роль: {role}',
  membersLead: 'Приглашайте коллег, меняйте роли и удаляйте участников.',
} as const satisfies Messages<'webOrganization'>;
