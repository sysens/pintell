import { describe, expect, it } from 'vitest';

import { decodeEntities, linesOf, parseHtml, textChunks, textOf } from './dom.js';

const PAGE = `<html><head><style>.x{}</style><script>var hidden = "no";</script></head>
<body>
  <div id="a">  First <b>bold</b>
    <span id="dup">one</span><span id="dup">two</span>
  </div>
  <pre id="p">Fiji
Uzbekistan</pre>
  <!-- a comment -->
</body></html>`;

describe('parseHtml', () => {
  it('indexes the first element per id, as getElementById does', () => {
    const page = parseHtml(PAGE);
    expect(textOf(page.byId('dup'))).toBe('one');
    expect(page.byId('missing')).toBeUndefined();
    expect(page.ids).toContain('p');
  });
});

describe('text extraction', () => {
  it('joins trimmed runs and ignores scripts, styles and comments', () => {
    const page = parseHtml(PAGE);
    const text = textOf(page.$.root()[0]);
    expect(text).toContain('First bold one two');
    expect(text).not.toContain('hidden');
    expect(text).not.toContain('comment');
  });

  it('keeps the lines of a pre block apart', () => {
    const page = parseHtml(PAGE);
    expect(linesOf(page.byId('p'))).toEqual(['Fiji', 'Uzbekistan']);
  });

  it('can leave out a subtree', () => {
    const page = parseHtml(PAGE);
    const chunks = textChunks(page.byId('a'), {
      skip: (node) => page.$(node).attr('id') === 'dup',
    });
    expect(chunks).toEqual(['First', 'bold']);
  });

  it('returns nothing for a missing node', () => {
    expect(textOf(undefined)).toBe('');
    expect(linesOf(undefined)).toEqual([]);
  });
});

describe('decodeEntities', () => {
  it('decodes a second, left-over layer of references', () => {
    expect(decodeEntities('&#39;CsrnId&#39;:&#x27;x&#x27; &amp; &quot;q&quot;')).toBe(
      `'CsrnId':'x' & "q"`,
    );
  });

  it('leaves unknown references alone', () => {
    expect(decodeEntities('&bogus; &#0;')).toBe('&bogus; &#0;');
  });
});
