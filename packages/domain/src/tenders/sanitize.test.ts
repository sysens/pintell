import { describe, expect, it } from 'vitest';

import { htmlToText, sanitizeNoticeHtml } from './sanitize.js';

describe('sanitizeNoticeHtml', () => {
  it('keeps allowed markup', () => {
    const cleaned = sanitizeNoticeHtml('<p>Hello <b>world</b><br><ul><li>one</li></ul></p>');
    expect(cleaned).toContain('<b>world</b>');
    expect(cleaned).toContain('<li>one</li>');
  });

  it('removes a script tag together with its payload', () => {
    const cleaned = sanitizeNoticeHtml("<p>ok</p><script>alert('xss')</script>");
    expect(cleaned.toLowerCase()).not.toContain('script');
    expect(cleaned).not.toContain('alert');
  });

  it('removes event handler attributes', () => {
    const cleaned = sanitizeNoticeHtml('<div onclick="steal()" onmouseover="x()">text</div>');
    expect(cleaned.toLowerCase()).not.toContain('onclick');
    expect(cleaned.toLowerCase()).not.toContain('onmouseover');
    expect(cleaned).toContain('text');
  });

  it.each([
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    ' javascript:alert(1)',
    'data:text/html,<b>x</b>',
    'vbscript:x',
  ])('drops the %s link target', (href) => {
    const cleaned = sanitizeNoticeHtml(`<a href="${href}">click</a>`);
    expect(cleaned.toLowerCase()).not.toMatch(/javascript:|data:|vbscript:/);
    expect(cleaned).toContain('click');
  });

  it('refuses protocol-relative links', () => {
    expect(sanitizeNoticeHtml('<a href="//evil.example/x">x</a>')).not.toContain('evil.example');
  });

  it('keeps safe links and opens them without an opener', () => {
    const cleaned = sanitizeNoticeHtml(
      '<a href="https://worldbank.org" rel="opener" target="_blank">wb</a>',
    );
    expect(cleaned).toBe(
      '<a href="https://worldbank.org" rel="noopener noreferrer nofollow">wb</a>',
    );
  });

  it('keeps mailto links', () => {
    expect(sanitizeNoticeHtml('<a href="mailto:piu@example.uz">mail</a>')).toContain(
      'mailto:piu@example.uz',
    );
  });

  it('strips iframe and style blocks with their content', () => {
    const cleaned = sanitizeNoticeHtml(
      '<style>body{display:none}</style><iframe src="//evil"></iframe><p>hi</p>',
    );
    expect(cleaned.toLowerCase()).not.toContain('iframe');
    expect(cleaned).not.toContain('display:none');
    expect(cleaned).toBe('<p>hi</p>');
  });

  it('strips object, embed, noscript, template and svg content', () => {
    const cleaned = sanitizeNoticeHtml(
      '<object>o</object><embed src="x"><noscript>n</noscript><template>t</template>' +
        '<svg><script>s</script></svg><p>kept</p>',
    );
    expect(cleaned).toBe('<p>kept</p>');
  });

  it('strips class and style attributes', () => {
    const cleaned = sanitizeNoticeHtml("<div class='row col-sm-12' style='color:red'>x</div>");
    expect(cleaned).toBe('<div>x</div>');
  });

  it('removes an image with an onerror handler entirely', () => {
    const cleaned = sanitizeNoticeHtml('<img src=x onerror="alert(1)">');
    expect(cleaned.toLowerCase()).not.toContain('onerror');
    expect(cleaned.toLowerCase()).not.toContain('<img');
  });

  it('escapes text that only looks like markup', () => {
    expect(sanitizeNoticeHtml('<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>')).toBe(
      '<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>',
    );
  });

  it('drops empty paragraphs and collapses no-break padding', () => {
    expect(sanitizeNoticeHtml('<p>&nbsp;</p><p>a&nbsp;&nbsp;&nbsp;b</p>')).toBe('<p>a b</p>');
  });

  it('handles empty input', () => {
    expect(sanitizeNoticeHtml(null)).toBe('');
    expect(sanitizeNoticeHtml('')).toBe('');
  });
});

describe('htmlToText', () => {
  it('flattens markup', () => {
    expect(htmlToText('<p>Hello   <b>world</b></p>')).toBe('Hello world');
  });

  it('separates block elements', () => {
    expect(htmlToText('<p>first</p><p>second</p><br>third')).toBe('first second third');
  });

  it('decodes entities rather than leaving them for every caller', () => {
    expect(htmlToText('<p>R&amp;D &eacute;tude&nbsp;d&#39;impact &lt;draft&gt;</p>')).toBe(
      "R&D étude d'impact <draft>",
    );
  });

  it('drops script content', () => {
    expect(htmlToText('<p>a</p><script>var x = 1;</script><p>b</p>')).toBe('a b');
  });

  it('truncates with an ellipsis', () => {
    expect(htmlToText('<p>abcdefghij</p>', { maxLength: 5 })).toBe('abcd…');
  });

  it('keeps a link target after its text when asked', () => {
    const html = 'The <a href="https://x.io/tor?a=1&amp;b=2">Terms of Reference</a> are online.';
    expect(htmlToText(html)).toBe('The Terms of Reference are online.');
    expect(htmlToText(html, { keepLinkTargets: true })).toBe(
      'The Terms of Reference https://x.io/tor?a=1&b=2 are online.',
    );
  });

  it('does not repeat a link whose text is its own address', () => {
    const html = '<a href="https://x.io/a">https://x.io/a</a>';
    expect(htmlToText(html, { keepLinkTargets: true })).toBe('https://x.io/a');
  });

  it('never keeps an unsafe link target', () => {
    expect(htmlToText('<a href="javascript:alert(1)">click</a>', { keepLinkTargets: true })).toBe(
      'click',
    );
  });
});
