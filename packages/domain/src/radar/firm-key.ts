import { nameKey } from '../compliance/sanctions/names.js';

/**
 * Words that say what a firm does or how it is organised, not who it is
 * (TenderRadar's `norm_firm`), with their Turkish spellings and the Turkish
 * legal forms `nameKey` does not cut: the World Bank lists "COSMOS YATIRIM
 * HOLDING A.S.", a notice may print "Cosmos Yatırım Holding Anonim Şirketi".
 */
const GENERIC = new Set([
  'group',
  'grup',
  'holding',
  'holdings',
  'international',
  'uluslararasi',
  'consulting',
  'consultants',
  'musavirlik',
  'danismanlik',
  'engineering',
  'muhendislik',
  'sanayi',
  'san',
  'ticaret',
  'tic',
  've',
  'anonim',
  'sirketi',
  'sti',
]);

/**
 * Shorter than this, what is left names too many firms: "Alpha Consulting"
 * and "Alpha Engineering" stay two firms (TenderRadar's six characters).
 */
const MIN_LOOSE_LENGTH = 6;

/**
 * A looser key than `nameKey`, for the radar's own comparisons only (who wins
 * at a buyer, which listed name a bidder resembles): never stored, so company
 * identity elsewhere is untouched. The Turkish dotless ı is read as i (not a
 * word break), the trailing "A.Ş." and the generic words above are dropped.
 * When that leaves too little, the full key is returned instead: a name is
 * never folded down to a generic word or a short stem.
 */
export function looseFirmKey(name: string): string {
  const key = nameKey(name.replace(/ı/gu, 'i'));
  const loose = key
    .replace(/ a s$/u, '')
    .split(' ')
    .filter((word) => word !== '' && !GENERIC.has(word))
    .join(' ');
  return loose.length >= MIN_LOOSE_LENGTH ? loose : key;
}
