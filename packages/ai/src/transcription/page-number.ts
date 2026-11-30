/** A hyphen, a dash or a minus: what a printed page number is often framed by, as in "- 6 -". */
const DASH = '[\\-‐-―−]';

/**
 * A line that holds nothing but a page number: "6", "- 6 -", "Page 6 of 9",
 * "6 / 9", "Стр. 6 из 9", "Страница 6", "6-bet", "Sahifa 6".
 */
const PAGE_NUMBER_LINE = new RegExp(
  `^${DASH}*\\s*(?:(?:page|pg\\.|p\\.|стр\\.?|страница|sahifa|bet)\\s*)?(\\d{1,4})` +
    `(?:\\s*(?:of|из|/)\\s*\\d{1,4})?(?:\\s*-?\\s*(?:bet|sahifa|бет))?\\s*${DASH}*$`,
  'iu',
);

function isPageNumber(line: string | undefined, page: number): boolean {
  const match = line?.trim().match(PAGE_NUMBER_LINE);
  return match?.[1] !== undefined && Number(match[1]) === page;
}

/**
 * A page's text without the page number printed above or below it.
 *
 * The prompt asks for no page numbers; this catches one that slips through.
 * Left in, it lands between the two halves of a sentence that runs on to the
 * next page ("за последние 10 6 лет") and in every quote of that sentence.
 * Only a line that is the page's first or last, holds nothing but a number,
 * and gives this very page's number is taken out: a figure of the text on a
 * line of its own almost never meets all three, and a page numbered otherwise
 * is left to the prompt rather than guessed at.
 */
export function withoutPageNumber(text: string, page: number): string {
  const lines = text.trim().split('\n');
  let start = 0;
  let end = lines.length;
  if (end > start && isPageNumber(lines[end - 1], page)) {
    end -= 1;
  }
  if (end > start && isPageNumber(lines[start], page)) {
    start += 1;
  }
  return lines.slice(start, end).join('\n').trim();
}
