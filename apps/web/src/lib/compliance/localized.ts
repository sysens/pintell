import type { LocalizedText } from '@pintell/contracts';

/** A text in the reader's locale; English when that translation is empty. */
export function inLocale(text: LocalizedText, locale: keyof LocalizedText): string {
  return text[locale].trim() === '' ? text.en : text[locale];
}
