/**
 * A name in the three product languages. Uzbek is Latin script with the
 * product's orthography: `‘` (U+2018) in oʻ/gʻ and `’` (U+2019) as the
 * tutuq belgisi, matching the i18n catalogues.
 */
export interface LocalizedName {
  en: string;
  uz: string;
  ru: string;
}

export interface ExpertRoleSeed {
  slug: string;
  name: LocalizedName;
  /** Search vocabulary as written in the source list; never verdict evidence. */
  signalTerms: readonly string[];
}

export interface ExpertFamilySeed {
  slug: string;
  name: LocalizedName;
  /** In the source list's order, which carries meaning. */
  roles: readonly ExpertRoleSeed[];
}
