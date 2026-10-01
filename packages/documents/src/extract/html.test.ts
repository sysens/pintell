import { describe, expect, it } from 'vitest';

import { htmlBytesToText, htmlToText } from './html.js';

describe('htmlToText', () => {
  it('flattens markup into lines at block boundaries', () => {
    expect(
      htmlToText(
        '<html><body><h1>Terms of Reference</h1><p>Scope of <b>services</b>.</p></body></html>',
      ),
    ).toBe('Terms of Reference\nScope of services.');
  });

  it('drops scripts, styles and the head', () => {
    const html =
      '<html><head><title>Portal</title><style>p{}</style></head><body><script>track()</script><p>ToR</p></body></html>';
    expect(htmlToText(html)).toBe('ToR');
  });

  it('keeps each table row on one line with its cells separated', () => {
    // Qualification criteria live in tables far more often than in prose.
    const html =
      '<table><tr><th>Criterion</th><th>Single Entity</th><th>Each Party</th></tr>' +
      '<tr><td>Similar contracts</td><td>2</td><td>1</td></tr></table>';
    expect(htmlToText(html)).toBe(
      'Criterion | Single Entity | Each Party\nSimilar contracts | 2 | 1',
    );
  });

  it('keeps empty cells so columns stay aligned, and drops empty rows', () => {
    const html =
      '<table><tr><td>Turnover</td><td></td><td>USD 5m</td></tr><tr><td> </td><td></td></tr></table>';
    expect(htmlToText(html)).toBe('Turnover |  | USD 5m');
  });

  it('folds paragraphs and nested tables inside a cell into that cell', () => {
    const html =
      '<table><tr><td><p>Audited</p><p>accounts</p></td>' +
      '<td><table><tr><td>2021</td><td>2022</td></tr></table></td></tr></table>';
    expect(htmlToText(html)).toBe('Audited accounts | 2021 2022');
  });

  it('turns line breaks into lines and preserves preformatted text', () => {
    expect(htmlToText('<p>Line one<br>Line two</p><pre>a  b\n  c</pre>')).toBe(
      'Line one\nLine two\na  b\n  c',
    );
  });

  it('decodes entities', () => {
    expect(htmlToText('<p>Bidder&rsquo;s &amp; JV&nbsp;member</p>')).toBe('Bidder’s & JV member');
  });
});

describe('htmlBytesToText', () => {
  it('reads the charset from a meta tag', () => {
    const head = Buffer.from('<html><head><meta charset="windows-1251"></head><body><p>', 'latin1');
    const body = Buffer.from([0xd2, 0xe5, 0xed, 0xe4, 0xe5, 0xf0]);
    expect(
      htmlBytesToText(Buffer.concat([head, body, Buffer.from('</p></body></html>')]), null),
    ).toBe('Тендер');
  });

  it('defaults to UTF-8 rather than windows-1252 when nothing is declared', () => {
    expect(htmlBytesToText(Buffer.from('<p>Тендер</p>', 'utf8'), null)).toBe('Тендер');
  });

  it('uses the transport charset when the page declares none', () => {
    const bytes = Buffer.concat([
      Buffer.from('<p>'),
      Buffer.from([0xd2, 0xe5, 0xed, 0xe4, 0xe5, 0xf0]),
      Buffer.from('</p>'),
    ]);
    expect(htmlBytesToText(bytes, 'windows-1251')).toBe('Тендер');
  });
});
