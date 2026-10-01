import { noticeFormFieldsEn } from './fields.en.js';
import { noticeFormGuidanceEn } from './guidance.en.js';
import { noticeFormPageEn } from './page.en.js';

/**
 * Operator console: the manual tender form (module `notices`) — every column of the
 * notice model, the duplicate check, document links and uploads. Split into parts (page
 * chrome, field labels, guidance) to stay readable.
 */
export const consoleNoticeFormEn = {
  meta: {
    create: 'Add tender',
    edit: 'Edit tender',
  },
  ...noticeFormPageEn,
  ...noticeFormFieldsEn,
  ...noticeFormGuidanceEn,
} as const;
