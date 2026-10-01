/**
 * What a passage costs in the prompt, and nothing else. Four things happen and
 * no fifth: markup is dropped, whitespace runs collapse (paragraph breaks
 * survive), control and zero-width characters go, and a title the passage
 * opens with is not printed twice. Words, figures, currency codes and
 * punctuation are untouched — the model is told to quote figures exactly, and
 * a compressor that normalised "USD 22.4 million" would make that impossible.
 *
 * The reader's copy is never compressed: the front end renders the stored
 * passage, and highlights are measured against it.
 */
export const PASSAGE_MAX_CHARS = 1200;

const TAG = /<[^>]{1,200}>/g;
// eslint-disable-next-line no-control-regex -- stripping control characters is the purpose
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;
const ZERO_WIDTH = /[\u200b-\u200f\ufeff]/g;
const HORIZONTAL_SPACE = /[^\S\n]+/g;
const BLANK_LINES = /\n{3,}/g;

export function compressPassage(
  text: string,
  options: { maxChars?: number; title?: string } = {},
): string {
  const limit = options.maxChars ?? PASSAGE_MAX_CHARS;
  let cleaned = text
    .replace(TAG, ' ')
    .replace(CONTROL, ' ')
    .replace(ZERO_WIDTH, '')
    .replace(HORIZONTAL_SPACE, ' ')
    .replace(BLANK_LINES, '\n\n')
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .trim();
  if (options.title !== undefined && options.title !== '') {
    cleaned = dropLeadingTitle(cleaned, options.title);
  }
  if (cleaned.length <= limit) {
    return cleaned;
  }
  // Cut on a word and say so, so a sentence that stops mid-clause is not read
  // as the source's own wording.
  const head = cleaned.slice(0, limit);
  const lastSpace = head.lastIndexOf(' ');
  const cut = (lastSpace > 0 ? head.slice(0, lastSpace) : head).replace(/[\s,;:-]+$/, '');
  return `${cut} …`;
}

/**
 * The prompt already names the tender beside every passage, and a notice's
 * first chunk very often opens with that same line; two copies cost tokens and
 * give the model two spellings of one fact. Titles under 12 characters are too
 * generic to strip safely.
 */
function dropLeadingTitle(text: string, title: string): string {
  const head = title.split(/\s+/).filter(Boolean).join(' ').toLowerCase();
  if (head.length < 12) {
    return text;
  }
  const body = text.trimStart();
  if (body.slice(0, head.length).toLowerCase() === head) {
    return body.slice(head.length).replace(/^[\s.:\-—–]+/, '');
  }
  return text;
}
