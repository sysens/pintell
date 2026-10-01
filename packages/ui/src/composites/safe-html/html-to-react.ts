import { createElement, type ReactNode } from 'react';

/**
 * Allow-list HTML to React conversion, ported from the legacy SafeHtml.
 *
 * The string is parsed with DOMParser into an inert document (no script runs,
 * no resource loads) and only allow-listed nodes are turned into React
 * elements. Every attribute is dropped except `href` on links, and only when it
 * resolves to http, https or mailto. Anything else becomes plain text or
 * disappears. No markup ever reaches `dangerouslySetInnerHTML`.
 */

export const ALLOWED_TAGS: ReadonlySet<string> = new Set([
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
]);

/** Dropped together with their whole subtree, text included. */
export const DROPPED_SUBTREES: ReadonlySet<string> = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'noscript',
  'template',
  'svg',
  'math',
]);

const SAFE_PROTOCOLS: ReadonlySet<string> = new Set(['http:', 'https:', 'mailto:']);

const VOID_TAGS: ReadonlySet<string> = new Set(['br', 'hr']);

/** React rejects text directly inside these, so whitespace between rows and cells is discarded. */
const TABLE_STRUCTURE: ReadonlySet<string> = new Set(['table', 'thead', 'tbody', 'tr']);

/**
 * The absolute URL for a link, or `undefined` when it is missing, unparseable
 * or uses any other scheme. WHATWG URL parsing strips the tabs, newlines and
 * leading control characters used to disguise `javascript:`.
 */
export function safeHref(raw: string | null, base: string): string | undefined {
  if (!raw) {
    return undefined;
  }
  let url: URL;
  try {
    url = new URL(raw, base);
  } catch {
    // An unparseable href is dropped on purpose: the link text is still rendered.
    return undefined;
  }
  return SAFE_PROTOCOLS.has(url.protocol) ? url.href : undefined;
}

function convertChildren(
  nodes: NodeListOf<ChildNode>,
  key: string,
  parentTag: string,
  base: string,
) {
  const result: ReactNode[] = [];
  nodes.forEach((child, index) => {
    if (
      TABLE_STRUCTURE.has(parentTag) &&
      child.nodeType === Node.TEXT_NODE &&
      !child.textContent?.trim()
    ) {
      return;
    }
    const converted = convert(child, `${key}.${String(index)}`, base);
    if (converted !== null && converted !== '') {
      result.push(converted);
    }
  });
  return result;
}

function convert(node: ChildNode, key: string, base: string): ReactNode {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent ?? '';
  }
  // Comments, processing instructions and anything else that is not an element.
  if (!(node instanceof Element)) {
    return null;
  }

  const tag = node.tagName.toLowerCase();
  if (DROPPED_SUBTREES.has(tag)) {
    return null;
  }

  const children = convertChildren(node.childNodes, key, tag, base);

  if (!ALLOWED_TAGS.has(tag)) {
    // Unknown element: keep its readable content, discard the element itself.
    return children.length > 0 ? createElement('span', { key }, children) : null;
  }

  if (VOID_TAGS.has(tag)) {
    return createElement(tag, { key });
  }

  if (tag === 'a') {
    const href = safeHref(node.getAttribute('href'), base);
    if (!href) {
      return createElement('span', { key }, children);
    }
    return createElement(
      'a',
      { key, href, target: '_blank', rel: 'noopener noreferrer nofollow' },
      children,
    );
  }

  return createElement(tag, { key }, children.length > 0 ? children : undefined);
}

/**
 * Converts an HTML string into React nodes. Browser-only: needs DOMParser.
 * `base` resolves relative links (the page origin).
 */
export function htmlToReact(html: string, base: string): ReactNode[] {
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  return convertChildren(parsed.body.childNodes, 'n', 'body', base);
}
