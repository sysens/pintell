import { foldAccents } from './text.js';

/**
 * The readable tail of a tender URL: `/tenders/OP00459233/construction-of-rural-roads`.
 *
 * The id alone resolves the page; the slug is for people and search engines,
 * so a stale or edited slug must never break a link (the route redirects to
 * the canonical one). Titles arrive in Russian as often as English here, and a
 * percent-encoded Cyrillic slug is unreadable in a shared link, so Cyrillic is
 * transliterated — including the letters of Uzbek, Kazakh, Kyrgyz, Tajik,
 * Ukrainian and Belarusian Cyrillic.
 */

const CYRILLIC: Readonly<Record<string, string>> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ё: 'yo',
  ж: 'zh',
  з: 'z',
  и: 'i',
  й: 'y',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'kh',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'shch',
  ъ: '',
  ы: 'y',
  ь: '',
  э: 'e',
  ю: 'yu',
  я: 'ya',
  // Uzbek, Kazakh, Kyrgyz, Tajik
  ў: 'o',
  қ: 'q',
  ғ: 'g',
  ҳ: 'h',
  ә: 'a',
  ң: 'ng',
  ө: 'o',
  ұ: 'u',
  ү: 'u',
  һ: 'h',
  ӣ: 'i',
  ӯ: 'u',
  ҷ: 'j',
  // Ukrainian, Belarusian
  є: 'ye',
  і: 'i',
  ї: 'yi',
  ґ: 'g',
};

const CYRILLIC_RE = /[\u{400}-\u{4ff}]/gu;

/** Default cap: long enough to carry a title's meaning, short enough for a shared link. */
export const TENDER_SLUG_MAX_LENGTH = 80;

/** Used when nothing readable survives (a title of symbols, or none). */
export const TENDER_SLUG_FALLBACK = 'tender';

export function transliterateCyrillic(text: string): string {
  return text.toLowerCase().replace(CYRILLIC_RE, (letter) => CYRILLIC[letter] ?? '');
}

/**
 * A URL-safe slug (`[a-z0-9-]`, no leading, trailing or doubled hyphens) cut at
 * a word boundary, never mid-word.
 */
export function tenderSlug(
  title: string | null | undefined,
  maxLength: number = TENDER_SLUG_MAX_LENGTH,
): string {
  const words = foldAccents(transliterateCyrillic(title ?? ''))
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter((word) => word !== '');
  let slug = '';
  for (const word of words) {
    const next = slug === '' ? word : `${slug}-${word}`;
    if (next.length > maxLength) {
      break;
    }
    slug = next;
  }
  if (slug === '' && words[0] !== undefined) {
    // A single word longer than the cap is cut rather than dropped.
    slug = words[0].slice(0, maxLength);
  }
  return slug === '' ? TENDER_SLUG_FALLBACK : slug;
}
