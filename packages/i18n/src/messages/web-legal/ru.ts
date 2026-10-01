import type { Messages } from '../../canonical.js';
import { legalPrivacyRu } from './privacy.ru.js';
import { legalSourcesRu } from './sources.ru.js';
import { legalTermsRu } from './terms.ru.js';

export const webLegalRu = {
  ...legalSourcesRu,
  ...legalTermsRu,
  ...legalPrivacyRu,
} as const satisfies Messages<'webLegal'>;
