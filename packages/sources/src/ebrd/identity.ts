import { type BankIdentity, imageUrl } from '../logos/identity.js';

const HOME = 'https://www.ebrd.com/';

/**
 * The square mark from the header ("Header Mini Logo"). EBRD publishes its
 * marks only in white, on the navy of its own header (`.header-bg-top-row`),
 * so that navy is composed behind it.
 */
export const EBRD_IDENTITY: BankIdentity = {
  source: 'ebrd',
  name: 'European Bank for Reconstruction and Development',
  homepageUrl: HOME,
  upstream: 'ebrd',
  logo: {
    pageUrl: HOME,
    find: (page, pageUrl) => imageUrl(page, 'img[alt="Header Mini Logo"]', 'src', pageUrl),
    fallbackUrl: 'https://www.ebrd.com/content/dam/ebrd_dxp/background-images/Vector.svg',
    backdrop: '#082640',
  },
};
