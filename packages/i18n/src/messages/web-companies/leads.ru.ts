import type { LocaleMessages } from '../../types.js';
import type { teamLeadRosterEn } from './leads.en.js';

export const teamLeadRosterRu = {
  leads: {
    metaTitle: 'Руководители проектов Всемирного банка',
    metaDescription:
      'Сотрудники Всемирного банка, руководящие зеркалированными проектами: должность, подразделение, место работы и число открытых тендеров по их проектам.',
    title: 'Руководители проектов Всемирного банка',
    lead: 'Сотрудники банка, отвечающие за проекты, по которым объявлены тендеры. Сначала показаны те, чьи профили уже проверены.',
    link: 'Руководители проектов Всемирного банка',
    searchLabel: 'Поиск руководителей проектов',
    searchPlaceholder: 'Имя…',
    apply: 'Найти',
    reset: 'Сбросить',
    caption: 'Руководители проектов Всемирного банка',
    name: 'Имя',
    role: 'Должность и подразделение',
    dutyStation: 'Место работы',
    projects: 'Проекты',
    openNotices: 'Открытые тендеры',
    notChecked: 'Ещё не проверен',
    count:
      '{count, plural, one {# руководитель проекта} few {# руководителя проектов} many {# руководителей проектов} other {# руководителя проектов}}',
    emptyTitle: 'Руководители проектов не найдены',
    emptyBody: 'Попробуйте написать имя иначе.',
  },
} as const satisfies LocaleMessages<typeof teamLeadRosterEn>;
