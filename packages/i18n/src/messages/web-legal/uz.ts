import type { Messages } from '../../canonical.js';
import { legalPrivacyUz } from './privacy.uz.js';
import { legalSourcesUz } from './sources.uz.js';
import { legalTermsUz } from './terms.uz.js';

export const webLegalUz = {
  ...legalSourcesUz,
  ...legalTermsUz,
  ...legalPrivacyUz,
} as const satisfies Messages<'webLegal'>;
