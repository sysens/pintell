import { legalPrivacyEn } from './privacy.en.js';
import { legalSourcesEn } from './sources.en.js';
import { legalTermsEn } from './terms.en.js';

/** Terms of use, privacy notice and data sources pages of apps/web. */
export const webLegalEn = {
  ...legalSourcesEn,
  ...legalTermsEn,
  ...legalPrivacyEn,
} as const;
