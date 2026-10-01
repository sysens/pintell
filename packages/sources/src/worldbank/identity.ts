import { type BankIdentity, imageUrl } from '../logos/identity.js';

const HOME = 'https://www.worldbank.org/ext/en/home';

/**
 * The globe, as the homepage names its icon. The header's own logo is the
 * wide wordmark (220 × 44), which a square tile would shrink past reading.
 */
export const WORLD_BANK_IDENTITY: BankIdentity = {
  source: 'worldbank',
  name: 'The World Bank',
  homepageUrl: HOME,
  upstream: 'worldbank-site',
  logo: {
    pageUrl: HOME,
    find: (page, pageUrl) => imageUrl(page, 'link[rel~="icon"][href]', 'href', pageUrl),
    fallbackUrl: 'https://www.worldbank.org/content/dam/wbr-redesign/logos/wbg-favicon.png',
    backdrop: null,
  },
};
