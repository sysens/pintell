import { jsonValueSchema } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { parseJsonTolerant } from './json.js';
import { cleanText, escapeHtml, firstNonBlank, linesToHtml, parseCount, truncate } from './text.js';

describe('cleanText', () => {
  it('fails soft on every shape upstream sends', () => {
    expect(cleanText(undefined)).toBe('');
    expect(cleanText(null)).toBe('');
    expect(cleanText('  Kenya ')).toBe('Kenya');
    expect(cleanText(42)).toBe('42');
    expect(cleanText(['a', null, 'b'])).toBe('a b');
    expect(cleanText([{ docna: 'Nested title' }])).toBe('Nested title');
  });

  it('blanks the placeholders that mean no value', () => {
    expect(cleanText('N/A')).toBe('');
    expect(cleanText('None')).toBe('');
    expect(cleanText('null')).toBe('');
  });

  it('cuts to the column width without splitting a character', () => {
    expect(cleanText('X'.repeat(90), 32)).toHaveLength(32);
    expect(truncate('ab😀cd', 3)).toBe('ab😀');
  });
});

describe('small helpers', () => {
  it('picks the first non-blank value', () => {
    expect(firstNonBlank(undefined, '  ', null, ' b ', 'c')).toBe('b');
    expect(firstNonBlank()).toBe('');
  });

  it('reads counts strictly', () => {
    expect(parseCount('413000')).toBe(413_000);
    expect(parseCount(12)).toBe(12);
    expect(parseCount('')).toBeNull();
    expect(parseCount('12a')).toBeNull();
    expect(parseCount(-1)).toBeNull();
  });

  it('renders composed lines as escaped paragraphs', () => {
    expect(escapeHtml('<a href="x">&</a>')).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;');
    expect(linesToHtml('One\n\nTwo <b>')).toBe('<p>One</p>\n<p>Two &lt;b&gt;</p>');
  });
});

describe('parseJsonTolerant', () => {
  it('parses strict JSON as is', () => {
    expect(parseJsonTolerant('{"a": [1, "b"]}')).toEqual({ a: [1, 'b'] });
  });

  it('recovers a page whose strings carry raw control characters', () => {
    // A literal tab and form feed inside a string: strict JSON rejects both.
    const raw = '{"procnotices": [{"id": "OP1", "notice_text": "a\tb\fc"}]}';
    expect(() => jsonValueSchema.parse(JSON.parse(raw))).toThrow(SyntaxError);
    expect(parseJsonTolerant(raw)).toEqual({
      procnotices: [{ id: 'OP1', notice_text: 'a\tb\fc' }],
    });
  });

  it('still refuses what is not JSON at all', () => {
    expect(() => parseJsonTolerant('<html>maintenance</html>')).toThrow(SyntaxError);
    expect(() => parseJsonTolerant('{"a": "unterminated')).toThrow(SyntaxError);
  });
});
