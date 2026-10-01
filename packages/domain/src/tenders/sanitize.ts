import sanitizeHtml from 'sanitize-html';

/**
 * The security boundary for upstream notice HTML.
 *
 * Notice bodies are raw HTML authored by third parties. They are sanitised on
 * write, before storage, with a strict allow-list, so nothing downstream has to
 * trust them; the front end still renders through its own `SafeHtml` layer.
 *
 * - Only `ALLOWED_TAGS` survive; every other tag is dropped and its text kept.
 * - Every attribute outside `ALLOWED_ATTRIBUTES` is dropped, which disposes of
 *   the whole `on*` handler family, `style`, `srcdoc` and `class`.
 * - Script-like elements disappear with their content, so
 *   `<script>alert(1)</script>` cannot survive as the visible text `alert(1)`.
 * - Link targets are limited to http, https and mailto; protocol-relative
 *   URLs are refused too, and every surviving link opens without an opener.
 */

export const ALLOWED_TAGS: readonly string[] = [
  'p',
  'br',
  'b',
  'strong',
  'i',
  'em',
  'u',
  'ul',
  'ol',
  'li',
  'div',
  'span',
  'h1',
  'h2',
  'h3',
  'h4',
  'a',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'blockquote',
  'hr',
];

export const ALLOWED_ATTRIBUTES: Readonly<Record<string, readonly string[]>> = {
  a: ['href', 'title', 'rel'],
};

export const ALLOWED_SCHEMES: readonly string[] = ['http', 'https', 'mailto'];

/** Elements whose contents must vanish with them rather than be unwrapped as text. */
export const STRIP_WITH_CONTENT: readonly string[] = [
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'template',
  'noscript',
  'noembed',
  'noframes',
  'textarea',
  'option',
  'xmp',
  'svg',
  'math',
  'title',
  'head',
];

const LINK_REL = 'noopener noreferrer nofollow';

const SANITIZE_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [...ALLOWED_TAGS],
  allowedAttributes: Object.fromEntries(
    Object.entries(ALLOWED_ATTRIBUTES).map(([tag, attributes]) => [tag, [...attributes]]),
  ),
  allowedSchemes: [...ALLOWED_SCHEMES],
  allowedSchemesAppliedToAttributes: ['href'],
  allowProtocolRelative: false,
  disallowedTagsMode: 'discard',
  nonTextTags: [...STRIP_WITH_CONTENT],
  transformTags: {
    a: (tagName, attribs) => ({ tagName, attribs: { ...attribs, rel: LINK_REL } }),
  },
};

const EMPTY_PARAGRAPH = /<p>[\s\xa0]*<\/p>/gi;
// Upstream pads with runs of &nbsp; as manual spacing; one survives as a space.
const NBSP_RUN = /\xa0(?:[ \t]*\xa0)+/g;
const HORIZONTAL_SPACE = /[ \t\r\f\v]+/g;
const BLANK_LINES = /\n{3,}/g;

/** A safe HTML fragment for upstream `raw` (`""` when there is nothing). */
export function sanitizeNoticeHtml(raw: string | null | undefined): string {
  if (!raw) {
    return '';
  }
  return sanitizeHtml(raw, SANITIZE_OPTIONS)
    .replace(EMPTY_PARAGRAPH, '')
    .replace(NBSP_RUN, ' ')
    .replace(HORIZONTAL_SPACE, ' ')
    .replace(BLANK_LINES, '\n\n')
    .trim();
}

/** Tags that end a line of text, so "<p>a</p><p>b</p>" flattens to "a b", not "ab". */
const BLOCK_BOUNDARY =
  /<(?:br|hr|\/?(?:p|div|li|ul|ol|tr|td|th|h[1-6]|table|thead|tbody|blockquote))\b[^>]*>/gi;
const ANCHOR = /<a href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g;
const ANY_TAG = /<[^>]+>/g;

/** Undoes sanitize-html's output escaping; the parser already decoded every entity. */
function unescapeOutput(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&');
}

export interface HtmlToTextOptions {
  /** Truncate to this many characters, ending with an ellipsis. */
  readonly maxLength?: number;
  /**
   * Keep each link's target after its text ("Terms of Reference https://…").
   * Flattening a link to its text alone loses the URL — the legacy flattener
   * did, so a TOR linked as words was invisible to link discovery.
   */
  readonly keepLinkTargets?: boolean;
}

/** Flattens HTML to one line of plain text with every entity decoded. */
export function htmlToText(
  raw: string | null | undefined,
  options: HtmlToTextOptions = {},
): string {
  if (!raw) {
    return '';
  }
  const spaced = raw.replace(BLOCK_BOUNDARY, ' $&');
  const keepLinks = options.keepLinkTargets === true;
  const flat = sanitizeHtml(spaced, {
    allowedTags: keepLinks ? ['a'] : [],
    allowedAttributes: keepLinks ? { a: ['href'] } : {},
    allowedSchemes: [...ALLOWED_SCHEMES],
    allowProtocolRelative: false,
    disallowedTagsMode: 'discard',
    nonTextTags: [...STRIP_WITH_CONTENT],
  });
  const linked = keepLinks
    ? flat.replace(ANCHOR, (_whole, href: string, inner: string) => {
        const label = inner.replace(ANY_TAG, ' ').trim();
        return label === href || label === '' ? ` ${href} ` : ` ${label} ${href} `;
      })
    : flat;
  const text = unescapeOutput(linked.replace(ANY_TAG, ' ')).replace(/\s+/g, ' ').trim();
  const limit = options.maxLength;
  if (limit !== undefined && limit > 0 && text.length > limit) {
    return `${text.slice(0, Math.max(0, limit - 1)).trimEnd()}…`;
  }
  return text;
}
