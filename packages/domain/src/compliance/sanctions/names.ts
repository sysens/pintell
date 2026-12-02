/**
 * A firm's name reduced to what two spellings of it share, for sanctions
 * screening (M3 §5: "ism kirill va lotin transliteratsiyasida farq qiladi").
 * "ООО «Навои Мухандислик»", "Navoiy Muhandislik MChJ" and "NAVOI MUHANDISLIK
 * LLC" all reduce to nearly the same key: Cyrillic is transliterated, case and
 * accents and apostrophes are dropped, the legal form is cut, and the sounds
 * transliterations disagree on (х/kh/x, қ/q/k) are merged.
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
  ў: 'o',
  қ: 'q',
  ғ: 'g',
  ҳ: 'h',
  ә: 'a',
  ө: 'o',
  ү: 'u',
  ұ: 'u',
  ң: 'ng',
  і: 'i',
  є: 'ye',
  ї: 'yi',
};

/** Legal forms and their abbreviations, in the languages firms here register in. */
const LEGAL_FORMS: readonly string[] = [
  'limited liability company',
  'joint stock company',
  'obshchestvo s ogranichennoy otvetstvennostyu',
  'masuliyati cheklangan jamiyat',
  'aksiyadorlik jamiyati',
  'aktsionernoe obshchestvo',
  'company limited',
  'llc',
  'llp',
  'ltd',
  'limited',
  'inc',
  'incorporated',
  'corp',
  'corporation',
  'co',
  'company',
  'gmbh',
  'ag',
  'sa',
  'sarl',
  'srl',
  'spa',
  'bv',
  'nv',
  'plc',
  'jsc',
  'ojsc',
  'cjsc',
  'pjsc',
  'ooo',
  'oao',
  'zao',
  'pao',
  'ao',
  'mchj',
  'aj',
  'xk',
  'too',
  'tov',
];

/** Lowercases and writes Cyrillic (Russian, Uzbek, Kazakh, Tajik letters) in Latin. */
export function transliterate(text: string): string {
  let out = '';
  for (const char of text.toLowerCase()) {
    out += CYRILLIC[char] ?? char;
  }
  return out;
}

/** The comparable key of a name; empty when nothing distinctive is left. */
export function nameKey(name: string): string {
  const latin = transliterate(name)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[ʻʼ‘’'`"«»“”]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  let words = ` ${latin} `;
  for (const form of LEGAL_FORMS) {
    words = words.split(` ${form} `).join(' ');
  }
  return words
    .replace(/kh/g, 'h')
    .replace(/x/g, 'h')
    .replace(/q/g, 'k')
    .replace(/w/g, 'v')
    .replace(/\s+/g, ' ')
    .trim();
}

/** A key's trigrams (as `pg_trgm` pads them): compute once, compare many times. */
export function trigrams(key: string): Set<string> {
  const padded = `  ${key} `;
  const grams = new Set<string>();
  for (let index = 0; index + 3 <= padded.length; index += 1) {
    grams.add(padded.slice(index, index + 3));
  }
  return grams;
}

/** Jaccard similarity of two trigram sets, 0 to 1. */
export function gramSimilarity(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  if (a.size === 0 || b.size === 0) {
    return 0;
  }
  let shared = 0;
  for (const gram of a) {
    shared += b.has(gram) ? 1 : 0;
  }
  return shared / (a.size + b.size - shared);
}

/** Trigram similarity of two keys, 0 to 1 (as `pg_trgm` measures it). */
export function nameSimilarity(left: string, right: string): number {
  if (left === '' || right === '') {
    return 0;
  }
  return left === right ? 1 : gramSimilarity(trigrams(left), trigrams(right));
}
