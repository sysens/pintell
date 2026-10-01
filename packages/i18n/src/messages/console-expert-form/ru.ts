import type { Messages } from '../../canonical.js';
import { expertFormFieldsRu } from './fields.ru.js';
import { expertFormPageRu } from './page.ru.js';
import { expertFormWidgetsRu } from './widgets.ru.js';

export const consoleExpertFormRu = {
  meta: {
    create: 'Добавить эксперта',
    edit: 'Редактирование эксперта',
  },
  ...expertFormPageRu,
  ...expertFormFieldsRu,
  ...expertFormWidgetsRu,
} satisfies Messages<'consoleExpertForm'>;
