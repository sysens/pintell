import { type BankIdentity, imageUrl } from '../logos/identity.js';

const HOME = 'https://www.aiib.org/en/index.html';

export const AIIB_IDENTITY: BankIdentity = {
  source: 'aiib',
  name: 'Asian Infrastructure Investment Bank',
  homepageUrl: HOME,
  upstream: 'aiib',
  logo: {
    pageUrl: HOME,
    find: (page, pageUrl) => imageUrl(page, 'img[alt*="AIIB"]', 'src', pageUrl),
    // The header logo every aiib.org page loads.
    fallbackUrl: 'https://www.aiib.org/_common/base/img/logo-aiib.svg',
    backdrop: null,
  },
};
