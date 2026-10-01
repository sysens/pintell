/**
 * The readable tail of a tender URL: `/tenders/OP00459233/construction-of-rural-roads`.
 *
 * A port of `tenderSlug` in `@pintell/domain/tenders` (front ends may not
 * import server packages); the two must produce the same slug, which the
 * tests pin with the domain package's own examples. The id alone resolves the
 * page, so a stale slug never breaks a link: the route redirects to this one.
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

/** Letters NFKD cannot split into base + mark, so they survive mark removal. */
const UNDECOMPOSABLE: Readonly<Record<string, string>> = {
  œ: 'oe',
  æ: 'ae',
  ß: 'ss',
  ø: 'o',
  đ: 'd',
  ł: 'l',
  ı: 'i',
};

const CYRILLIC_RE = /[\u{400}-\u{4ff}]/gu;
const LATIN_MARKS = /(\p{Script=Latin})\p{M}+/gu;
const UNDECOMPOSABLE_RE = /[œæßøđłı]/g;

export const TENDER_SLUG_MAX_LENGTH = 80;
export const TENDER_SLUG_FALLBACK = 'tender';

/**
 * Second path segments that name member pages of a tender. A slug equal to one
 * of them would be routed to that page instead, so it gets a suffix.
 */
export const TENDER_TOOL_SEGMENTS = [
  'compliance',
  'similar-awards',
  'experts',
  'tor-letter',
  'partners',
] as const;
export type TenderTool = (typeof TENDER_TOOL_SEGMENTS)[number];

function fold(text: string): string {
  return text
    .toLowerCase()
    .replace(CYRILLIC_RE, (letter) => CYRILLIC[letter] ?? '')
    .normalize('NFKD')
    .replace(LATIN_MARKS, '$1')
    .normalize('NFC')
    .toLowerCase()
    .replace(UNDECOMPOSABLE_RE, (letter) => UNDECOMPOSABLE[letter] ?? letter);
}

/** `[a-z0-9-]`, no leading, trailing or doubled hyphens, cut at a word boundary. */
export function tenderSlug(
  title: string | null | undefined,
  maxLength: number = TENDER_SLUG_MAX_LENGTH,
): string {
  const words = fold(title ?? '')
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
    slug = words[0].slice(0, maxLength);
  }
  return slug === '' ? TENDER_SLUG_FALLBACK : slug;
}

/** The slug used in URLs: `tenderSlug`, kept clear of the member page segments. */
export function canonicalTenderSlug(title: string | null | undefined): string {
  const slug = tenderSlug(title);
  return (TENDER_TOOL_SEGMENTS as readonly string[]).includes(slug)
    ? `${slug}-${TENDER_SLUG_FALLBACK}`
    : slug;
}
