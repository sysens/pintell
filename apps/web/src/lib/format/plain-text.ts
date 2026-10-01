const ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: '’',
  nbsp: ' ',
};

/**
 * Text copied out of a PDF keeps the page's line breaks mid-sentence ("covers
 * one-tenth of the country's total\nland area"). A break before a lowercase
 * letter continues the sentence and becomes a space; breaks before a capital,
 * a bullet or a number, and after closing punctuation, are real and stay.
 */
export function reflowLines(text: string): string {
  return text.replace(/([^\n.:;!?])[ \t]*\n(?=\p{Ll})/gu, '$1 ');
}

/**
 * A readable plain-text rendition of sanitised notice HTML, for the first
 * server render and for readers without JavaScript (the rich version is drawn
 * by `SafeHtml` in the browser). Block ends become line breaks; tags are dropped.
 */
export function htmlToPlainText(html: string): string {
  return html
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/\s*(p|div|li|tr|h[1-6]|table|ul|ol)\s*>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&(#\d+|#x[\da-f]+|[a-z]+);/gi, (entity: string, code: string) => {
      if (!code.startsWith('#')) {
        return ENTITIES[code.toLowerCase()] ?? entity;
      }
      const hex = code[1] === 'x' || code[1] === 'X';
      const point = Number.parseInt(code.slice(hex ? 2 : 1), hex ? 16 : 10);
      return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : entity;
    })
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n\s*\n+/g, '\n\n')
    .trim();
}
