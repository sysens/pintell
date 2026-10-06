import type { LocaleMessages } from '../../types.js';
import type { profileEnumsEn } from './profile.en.js';
import { vocabListsRu } from './vocab-lists.ru.js';
import { vocabSectorsRu } from './vocab-sectors.ru.js';

export const profileEnumsRu = {
  profileSection: {
    legal: 'Юридические данные',
    registrations: 'Регистрация в системах банков',
    financials: 'Финансовые данные',
    projects: 'Проекты',
    staff: 'Персонал',
    certificates: 'Сертификаты и системы качества',
    integrity: 'Добросовестность и конфликт интересов',
    languages: 'Рабочие языки',
    other: 'Прочие сведения',
  },
  profilePriority: { P1: 'Обязательно', P2: 'Рекомендуется', P3: 'Позже' },
  vocab: { ...vocabSectorsRu, ...vocabListsRu },
} satisfies LocaleMessages<typeof profileEnumsEn>;
