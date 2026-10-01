import type { Messages } from '../../canonical.js';
import { expertsAdminRu } from './admin.ru.js';
import { expertsDirectoryRu } from './directory.ru.js';
import { expertsProfileRu } from './profile.ru.js';

export const consoleExpertsRu = {
  meta: {
    directory: 'Каталог экспертов',
    categories: 'Категории экспертов',
    terms: 'Справочники',
    profile: 'Профиль эксперта',
  },
  ...expertsDirectoryRu,
  ...expertsProfileRu,
  ...expertsAdminRu,
} satisfies Messages<'consoleExperts'>;
