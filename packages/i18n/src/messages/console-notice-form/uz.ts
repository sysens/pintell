import type { Messages } from '../../canonical.js';
import { noticeFormFieldsUz } from './fields.uz.js';
import { noticeFormGuidanceUz } from './guidance.uz.js';
import { noticeFormPageUz } from './page.uz.js';

export const consoleNoticeFormUz = {
  meta: {
    create: 'Tender qoʻshish',
    edit: 'Tenderni tahrirlash',
  },
  ...noticeFormPageUz,
  ...noticeFormFieldsUz,
  ...noticeFormGuidanceUz,
} satisfies Messages<'consoleNoticeForm'>;
