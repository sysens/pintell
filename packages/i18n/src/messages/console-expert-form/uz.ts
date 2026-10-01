import type { Messages } from '../../canonical.js';
import { expertFormFieldsUz } from './fields.uz.js';
import { expertFormPageUz } from './page.uz.js';
import { expertFormWidgetsUz } from './widgets.uz.js';

export const consoleExpertFormUz = {
  meta: {
    create: 'Ekspert qoʻshish',
    edit: 'Ekspertni tahrirlash',
  },
  ...expertFormPageUz,
  ...expertFormFieldsUz,
  ...expertFormWidgetsUz,
} satisfies Messages<'consoleExpertForm'>;
