import type { Messages } from '../../canonical.js';
import { noticeFormFieldsRu } from './fields.ru.js';
import { noticeFormGuidanceRu } from './guidance.ru.js';
import { noticeFormPageRu } from './page.ru.js';

export const consoleNoticeFormRu = {
  meta: {
    create: 'Добавить тендер',
    edit: 'Редактирование тендера',
  },
  ...noticeFormPageRu,
  ...noticeFormFieldsRu,
  ...noticeFormGuidanceRu,
} satisfies Messages<'consoleNoticeForm'>;
