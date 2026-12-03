/**
 * Turkish firm names come in two forms: the registered name in full
 * ("ARIKAN İNŞAAT TAAHHÜT TİCARET VE SANAYİ ANONİM ŞİRKETİ") and with the
 * trade register's short forms ("ARIKAN İNŞ. TAAH. TİC. VE SAN. A.Ş."). Banks
 * print both. Writing the short forms out, and folding the possessive
 * endings ("DANIŞMANLIĞI" / "DANIŞMANLIK"), lets `mergeFirms` see one name.
 *
 * Measured on production's bidders (2026-12-03): 424 Turkish names, 103 with
 * short forms; with the long legal forms ("ANONİM ŞİRKETİ" = "A.Ş.") this
 * joins 34 firms into 15, each checked by hand, and splits none.
 * Left out on purpose: names whose Turkish letters were lost upstream
 * ("NAAT" for İNŞAAT), and names that drop the descriptors entirely ("ADAY
 * GROUP"): the same first word is often another firm (FUJIFILM DIS TICARET
 * and FUJIFILM HEALTHCARE).
 */
const WRITTEN_OUT: Readonly<Record<string, string>> = {
  ins: 'insaat',
  insa: 'insaat',
  taah: 'taahhut',
  taahh: 'taahhut',
  tic: 'ticaret',
  ticr: 'ticaret',
  tc: 'ticaret',
  san: 'sanayi',
  sanayii: 'sanayi',
  tur: 'turizm',
  turz: 'turizm',
  hay: 'hayvancilik',
  hayv: 'hayvancilik',
  tar: 'tarim',
  dan: 'danismanlik',
  danis: 'danismanlik',
  danismanligi: 'danismanlik',
  muh: 'muhendislik',
  muhendisligi: 'muhendislik',
  mus: 'musavirlik',
  musavirligi: 'musavirlik',
  mim: 'mimarlik',
  mimarligi: 'mimarlik',
  hiz: 'hizmet',
  hizm: 'hizmet',
  hizmetler: 'hizmet',
  hizmetleri: 'hizmet',
  ith: 'ithalat',
  ihr: 'ihracat',
  paz: 'pazarlama',
  nak: 'nakliyat',
  nakl: 'nakliyat',
  elek: 'elektrik',
  mak: 'makina',
  makine: 'makina',
  end: 'endustri',
  endustrisi: 'endustri',
  yat: 'yatirim',
  mad: 'madencilik',
};

/**
 * Words only a Turkish firm name carries. "ve" ("and") counts, so "VIKING
 * EĞİTİM ARAÇLARI VE TİC." is read as Turkish; "san", "tur" or "dan" alone
 * do not, since "San Marco" or "Dan Consult" are not.
 */
const TURKISH = new Set([
  'ins',
  'insaat',
  'taah',
  'taahhut',
  'tic',
  'ticaret',
  'sanayi',
  'sanayii',
  'sti',
  'sirketi',
  'anonim',
  'turizm',
  'hayvancilik',
  'danismanlik',
  'danismanligi',
  'muhendislik',
  'muhendisligi',
  'musavirlik',
  'musavirligi',
  'hizmetleri',
  'nakliyat',
  've',
]);

/** Two Turkish words make a Turkish name. */
const MIN_TURKISH_WORDS = 2;

/**
 * The words of a Turkish firm name with its short forms written out and
 * "ve" dropped, or null when the name is not Turkish. `words` are folded
 * (lowercase, no accents, dots as separators: "İNŞ.TAAH." is two words).
 */
export function turkishWords(words: readonly string[]): string[] | null {
  const turkish = words.filter((word) => TURKISH.has(word)).length;
  if (turkish < MIN_TURKISH_WORDS) {
    return null;
  }
  return words.filter((word) => word !== 've').map((word) => WRITTEN_OUT[word] ?? word);
}
