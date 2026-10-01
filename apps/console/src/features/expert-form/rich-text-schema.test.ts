import { Editor } from '@tiptap/react';
import { afterEach, describe, expect, it } from 'vitest';

import {
  editorValue,
  LINK_REL,
  linkHrefFromInput,
  RICH_TEXT_EDITOR_PROPS,
  RICH_TEXT_EXTENSIONS,
  sanitizeRichTextHtml,
} from './rich-text-schema';

const HOSTILE = [
  '<h1 style="color:red">Title</h1>',
  '<p style="font-size:40px" class="lead" onclick="alert(1)">Lead <b>bold</b> <i>italic</i> ',
  '<u>under</u> <s>struck</s> <code>code</code></p>',
  '<img src="https://evil.example/x.png" onerror="alert(1)">',
  '<script>alert(1)</script><style>p { color: red }</style>',
  '<iframe src="https://evil.example"></iframe>',
  '<blockquote>Quote</blockquote><hr><pre><code>block</code></pre>',
  '<ul><li>one</li></ul><ol><li>two</li></ol>',
  '<p><a href="javascript:alert(1)">bad link</a> ',
  '<a href="https://example.org/cv" target="_blank" title="t" class="c">good link</a> ',
  '<a href="mailto:a@b.org">mail</a> <a href="/relative">relative</a></p>',
].join('');

const ALLOWED_TAGS = new Set(['p', 'strong', 'em', 'ul', 'ol', 'li', 'a']);

function expectWithinAllowList(html: string) {
  const body = new DOMParser().parseFromString(html, 'text/html').body;
  for (const element of Array.from(body.querySelectorAll('*'))) {
    const tag = element.tagName.toLowerCase();
    expect(ALLOWED_TAGS.has(tag), `<${tag}> in ${html}`).toBe(true);
    const attributes = element.getAttributeNames().sort();
    if (tag === 'a') {
      expect(attributes).toEqual(['href', 'rel']);
      expect(element.getAttribute('rel')).toBe(LINK_REL);
      expect(element.getAttribute('href')).toMatch(/^(https?|mailto):/);
    } else {
      expect(attributes, `<${tag}> attributes`).toEqual([]);
    }
  }
  expect(html).not.toMatch(/alert|javascript:|evil\.example|style|target|onerror/i);
}

const editors: Editor[] = [];

function createEditor(content: string): Editor {
  const editor = new Editor({
    element: document.createElement('div'),
    extensions: RICH_TEXT_EXTENSIONS,
    content,
    // jsdom has no layout, so scrolling the selection into view is skipped.
    editorProps: { ...RICH_TEXT_EDITOR_PROPS, handleScrollToSelection: () => true },
  });
  editors.push(editor);
  return editor;
}

afterEach(() => {
  for (const editor of editors.splice(0)) {
    editor.destroy();
  }
});

describe('rich-text editor output', () => {
  it('keeps only paragraphs, bold, italic, lists and safe links when content is set', () => {
    const html = createEditor(HOSTILE).getHTML();

    expectWithinAllowList(html);
    expect(html).toContain('<p>Title</p>');
    expect(html).toContain('<strong>bold</strong>');
    expect(html).toContain('<em>italic</em>');
    expect(html).toContain('<ul><li><p>one</p></li></ul>');
    expect(html).toContain('<ol><li><p>two</p></li></ol>');
    expect(html).toContain(`<a href="https://example.org/cv" rel="${LINK_REL}">good link</a>`);
    expect(html).toContain(`<a href="mailto:a@b.org" rel="${LINK_REL}">mail</a>`);
    // Refused links keep their text, not their target.
    expect(html).toContain('bad link');
    expect(html).toContain('relative');
  });

  it('cleans pasted HTML the same way', () => {
    const editor = createEditor('<p>Before</p>');
    editor.commands.focus('end');

    editor.view.pasteHTML(HOSTILE, new Event('paste') as ClipboardEvent);
    const html = editor.getHTML();

    expectWithinAllowList(html);
    expect(html).toContain('Before');
    expect(html).toContain('<strong>bold</strong>');
    expect(html).toContain(`<a href="https://example.org/cv" rel="${LINK_REL}">good link</a>`);
  });

  it('stores an empty editor as null and anything with text as HTML', () => {
    expect(editorValue(createEditor(''))).toBeNull();
    expect(editorValue(createEditor('<p></p>'))).toBeNull();
    expect(editorValue(createEditor('<p>Team lead</p>'))).toBe('<p>Team lead</p>');
  });
});

describe('sanitizeRichTextHtml', () => {
  it('drops embedded content and every attribute except a safe href', () => {
    const cleaned = sanitizeRichTextHtml(
      '<p style="x" data-a="1">Text<img src="x"><script>alert(1)</script></p>' +
        '<a href="https://example.org" target="_blank">ok</a><a href="javascript:void(0)">no</a>',
    );
    expect(cleaned).toBe('<p>Text</p><a href="https://example.org/">ok</a><a>no</a>');
  });
});

describe('linkHrefFromInput', () => {
  it('completes bare addresses and refuses other schemes', () => {
    expect(linkHrefFromInput('example.org/cv')).toBe('https://example.org/cv');
    expect(linkHrefFromInput(' https://example.org ')).toBe('https://example.org/');
    expect(linkHrefFromInput('name@example.org')).toBe('mailto:name@example.org');
    expect(linkHrefFromInput('javascript:alert(1)')).toBeNull();
    expect(linkHrefFromInput('ftp://example.org')).toBeNull();
    expect(linkHrefFromInput('   ')).toBeNull();
  });
});
