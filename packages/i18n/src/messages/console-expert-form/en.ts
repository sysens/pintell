import { expertFormFieldsEn } from './fields.en.js';
import { expertFormPageEn } from './page.en.js';
import { expertFormWidgetsEn } from './widgets.en.js';

/**
 * Operator console: the expert profile form, vocabulary picker and rich-text editor
 * (module `experts`). Split into parts (page chrome, fields, widgets) to stay readable.
 */
export const consoleExpertFormEn = {
  meta: {
    create: 'Add an expert',
    edit: 'Edit expert',
  },
  ...expertFormPageEn,
  ...expertFormFieldsEn,
  ...expertFormWidgetsEn,
} as const;
