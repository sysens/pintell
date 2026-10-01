import { describe, expect, it } from 'vitest';

import { decodeText } from './decode.js';
import { finaliseText, plainExtraction, TextCollector } from './text-cap.js';

describe('finaliseText', () => {
  it('removes NUL bytes before measuring, so only the NULs go', () => {
    // Postgres rejects 0x00 in a text value; one such PDF took down a legacy batch of 120.
    const raw = `Minimum average annual turnover\u0000 ${'x'.repeat(300)}`;
    const { text, truncated } = finaliseText(raw, 400_000);
    expect(text).not.toContain('\u0000');
    expect(text.length).toBe(raw.length - 1);
    expect(truncated).toBe(false);
  });

  it('caps the text and reports the truncation', () => {
    expect(finaliseText('abcdef', 4)).toEqual({ text: 'abcd', truncated: true });
  });

  it('never splits a surrogate pair at the cap', () => {
    const { text } = finaliseText('ab\u{1F600}cd', 3);
    expect(text).toBe('ab');
  });

  it('trims surrounding whitespace', () => {
    expect(finaliseText('  \n text \n', 100).text).toBe('text');
  });
});

describe('TextCollector', () => {
  it('stops accepting once past the cap', () => {
    const collector = new TextCollector(5);
    collector.add('abc');
    expect(collector.full).toBe(false);
    collector.add('def');
    expect(collector.full).toBe(true);
    collector.add('ghi');
    expect(collector.finish()).toEqual({ text: 'abcde', truncated: true });
  });

  it('strips NULs as it goes', () => {
    const collector = new TextCollector(10);
    collector.add('a\u0000b');
    expect(collector.finish()).toEqual({ text: 'ab', truncated: false });
  });

  it('refuses a non-positive cap', () => {
    expect(() => new TextCollector(0)).toThrow(RangeError);
  });
});

describe('plainExtraction', () => {
  it('treats any text as a text layer and whitespace as none', () => {
    expect(plainExtraction('text', 'ToR', 100)).toMatchObject({
      hasTextLayer: true,
      pageCount: null,
    });
    expect(plainExtraction('html', ' \n ', 100)).toMatchObject({ hasTextLayer: false, text: '' });
  });
});

describe('decodeText', () => {
  it('honours a UTF-8 byte-order mark and drops it', () => {
    expect(decodeText(Buffer.from('\ufeffTerms', 'utf8'))).toBe('Terms');
  });

  it('decodes UTF-16 in either byte order', () => {
    expect(
      decodeText(Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('Тендер', 'utf16le')])),
    ).toBe('Тендер');
    const bigEndian = Buffer.from('Тендер', 'utf16le').swap16();
    expect(decodeText(Buffer.concat([Buffer.from([0xfe, 0xff]), bigEndian]))).toBe('Тендер');
  });

  it('uses a declared charset and falls back to UTF-8 for unknown labels', () => {
    expect(decodeText(Buffer.from([0xd2, 0xe5, 0xed, 0xe4, 0xe5, 0xf0]), 'windows-1251')).toBe(
      'Тендер',
    );
    expect(decodeText(Buffer.from('Tender', 'utf8'), 'no-such-charset')).toBe('Tender');
  });

  it('marks invalid UTF-8 with replacement characters instead of failing', () => {
    expect(decodeText(Buffer.from([0x41, 0xff, 0x42]))).toBe('A\ufffdB');
  });
});
