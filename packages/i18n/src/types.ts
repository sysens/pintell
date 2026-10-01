/**
 * The shape a translation must have: every key of the canonical (English)
 * catalogue, each leaf a string. A missing, misspelled or extra key in a
 * `uz`/`ru` file is a compile error, not a string that silently falls back.
 */
export type LocaleMessages<Canonical> = {
  readonly [Key in keyof Canonical]: Canonical[Key] extends string
    ? string
    : LocaleMessages<Canonical[Key]>;
};
