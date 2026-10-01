import { type BankIdentity, imageUrl } from '../logos/identity.js';
import { DEFAULT_ADB_CONFIG } from './config.js';

/**
 * The mark in the header of the CMS pages the walk already reads. www.adb.org
 * itself answers a plain client with a browser challenge.
 */
export const ADB_IDENTITY: BankIdentity = {
  source: 'adb',
  name: 'Asian Development Bank',
  homepageUrl: 'https://www.adb.org/',
  upstream: 'adb',
  logo: {
    pageUrl: DEFAULT_ADB_CONFIG.homeUrl,
    find: (page, pageUrl) => imageUrl(page, 'img#CorpBrand', 'src', pageUrl),
    fallbackUrl: 'https://selfservice.adb.org/OA_MEDIA/ADBlogoR12.gif',
    backdrop: null,
  },
};
