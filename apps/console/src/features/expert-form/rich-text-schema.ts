import { Mark, type Editor, type EditorOptions, type Extensions } from '@tiptap/react';
import { StarterKit } from '@tiptap/starter-kit';

/**
 * What the experience description editor may produce: paragraphs, bold, italic, bullet
 * and numbered lists, and links to http, https or mailto — a subset of the API's
 * `informationHtml` allow-list, so nothing looks saved in the editor and then vanishes.
 * The ProseMirror schema drops every other node and attribute; pasted HTML is cleaned
 * before it is parsed as a second guard.
 */

export const LINK_REL = 'noopener noreferrer nofollow';

const LINK_PROTOCOLS: ReadonlySet<string> = new Set(['http:', 'https:', 'mailto:']);

/** The canonical absolute href, or null for anything but an http, https or mailto URL. */
export function safeLinkHref(raw: string | null): string | null {
  if (raw === null || raw.trim() === '') {
    return null;
  }
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    // Relative and malformed addresses are refused; the link text stays as plain text.
    return null;
  }
  return LINK_PROTOCOLS.has(url.protocol) ? url.href : null;
}

const HAS_SCHEME = /^[a-z][a-z\d+.-]*:/i;
const EMAIL = /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/;

/** The link dialog's input as an href: `example.org` → https, `name@host.org` → mailto. */
export function linkHrefFromInput(text: string): string | null {
  const trimmed = text.trim();
  if (trimmed === '') {
    return null;
  }
  if (HAS_SCHEME.test(trimmed)) {
    return safeLinkHref(trimmed);
  }
  return safeLinkHref(EMAIL.test(trimmed) ? `mailto:${trimmed}` : `https://${trimmed}`);
}

/**
 * A link mark that keeps only a safe `href` and always renders the same `rel` and no
 * `target` (Tiptap's own Link keeps pasted `target`, `class` and `title` attributes).
 */
export const SafeLink = Mark.create({
  name: 'link',
  priority: 1000,
  keepOnSplit: false,
  exitable: true,
  inclusive: false,
  addAttributes() {
    return {
      href: {
        default: null,
        parseHTML: (element: HTMLElement) => safeLinkHref(element.getAttribute('href')),
      },
    };
  },
  parseHTML() {
    return [
      {
        tag: 'a[href]',
        getAttrs: (element: HTMLElement) =>
          safeLinkHref(element.getAttribute('href')) === null ? false : null,
      },
    ];
  },
  renderHTML({ HTMLAttributes }) {
    const raw: string | null = typeof HTMLAttributes.href === 'string' ? HTMLAttributes.href : null;
    const href = safeLinkHref(raw);
    return href === null ? ['a', { rel: LINK_REL }, 0] : ['a', { href, rel: LINK_REL }, 0];
  },
});

/** Shared by every editor instance; one configured set keeps `useEditor` from re-applying it. */
export const RICH_TEXT_EXTENSIONS: Extensions = [
  StarterKit.configure({
    blockquote: false,
    code: false,
    codeBlock: false,
    dropcursor: false,
    gapcursor: false,
    hardBreak: false,
    heading: false,
    horizontalRule: false,
    link: false,
    strike: false,
    trailingNode: false,
    underline: false,
  }),
  SafeLink,
];

/** Elements removed with everything inside them before pasted HTML is parsed. */
const DROPPED_ELEMENTS: ReadonlySet<string> = new Set([
  'script',
  'style',
  'iframe',
  'frame',
  'object',
  'embed',
  'noscript',
  'template',
  'svg',
  'math',
  'img',
  'picture',
  'video',
  'audio',
  'canvas',
  'link',
  'meta',
  'title',
  'form',
  'input',
  'button',
  'select',
  'textarea',
]);

/**
 * Pasted HTML without embedded content and without any attribute except a safe `href`
 * on links. Browser-only (DOMParser builds an inert document: nothing runs or loads).
 */
export function sanitizeRichTextHtml(html: string): string {
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  for (const element of Array.from(parsed.body.querySelectorAll('*'))) {
    const tag = element.tagName.toLowerCase();
    if (DROPPED_ELEMENTS.has(tag)) {
      element.remove();
      continue;
    }
    const href = tag === 'a' ? safeLinkHref(element.getAttribute('href')) : null;
    for (const name of element.getAttributeNames()) {
      element.removeAttribute(name);
    }
    if (href !== null) {
      element.setAttribute('href', href);
    }
  }
  return parsed.body.innerHTML;
}

/** The stored value of an editor: its HTML, or null when it holds no text. */
export function editorValue(editor: Pick<Editor, 'isEmpty' | 'getHTML'>): string | null {
  return editor.isEmpty ? null : editor.getHTML();
}

/** ProseMirror props shared by the editor component and its tests. */
export const RICH_TEXT_EDITOR_PROPS: Pick<
  NonNullable<EditorOptions['editorProps']>,
  'transformPastedHTML'
> = {
  transformPastedHTML: (html) => sanitizeRichTextHtml(html),
};
