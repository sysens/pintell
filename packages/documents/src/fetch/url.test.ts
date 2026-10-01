import { describe, expect, it } from 'vitest';

import { hostKey, normaliseUrl, toDirectUrl, urlKey } from './url.js';

describe('normaliseUrl', () => {
  it('folds the scheme and host but keeps the query exactly', () => {
    // The query string decides what is served, so it survives untouched.
    expect(normaliseUrl('HTTPS://Docs.Example.COM/a?B=1&a=2#frag')).toBe(
      'https://docs.example.com/a?B=1&a=2',
    );
  });

  it('trims surrounding whitespace and drops a default port', () => {
    expect(normaliseUrl('  https://example.com:443/tor.pdf  ')).toBe('https://example.com/tor.pdf');
  });

  it('returns null for text that is not an absolute URL', () => {
    expect(normaliseUrl('   ')).toBeNull();
    expect(normaliseUrl('/relative/tor.pdf')).toBeNull();
  });
});

describe('urlKey', () => {
  it('gives two spellings of one URL the same key', () => {
    expect(urlKey('https://example.com/tor.pdf#page=3')).toBe(
      urlKey('https://EXAMPLE.com/tor.pdf'),
    );
  });

  it('keeps differing queries apart', () => {
    expect(urlKey('https://x.io/get?id=1')).not.toBe(urlKey('https://x.io/get?id=2'));
  });

  it('is a SHA-256 hex digest', () => {
    expect(urlKey('https://example.com/')).toMatch(/^[0-9a-f]{64}$/);
    expect(urlKey('not a url')).toBeNull();
  });
});

describe('hostKey', () => {
  it('is the lower-cased hostname', () => {
    expect(hostKey('https://Files.Ministry.gov.uz:8443/a')).toBe('files.ministry.gov.uz');
    expect(hostKey('nonsense')).toBeNull();
  });
});

describe('toDirectUrl', () => {
  // Google share links never serve the file at the printed URL.
  it('turns a Drive file link into a download', () => {
    expect(toDirectUrl('https://drive.google.com/file/d/1AbCdEfGhIjKlMnO/view?usp=sharing')).toBe(
      'https://drive.google.com/uc?export=download&id=1AbCdEfGhIjKlMnO',
    );
  });

  it('handles the multi-account /u/<n>/ form and keeps a resource key', () => {
    expect(
      toDirectUrl('https://drive.google.com/file/u/1/d/1AbCdEfGhIjKlMnO/view?resourcekey=0-abc'),
    ).toBe('https://drive.google.com/uc?export=download&id=1AbCdEfGhIjKlMnO&resourcekey=0-abc');
  });

  it('turns a Docs link into a PDF export', () => {
    expect(
      toDirectUrl('https://docs.google.com/document/d/1AbCdEfGhIjKlMnO/edit?usp=sharing'),
    ).toBe('https://docs.google.com/document/d/1AbCdEfGhIjKlMnO/export?format=pdf');
  });

  it('exports a spreadsheet as a spreadsheet and slides as a PDF', () => {
    expect(toDirectUrl('https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKl/edit')).toContain(
      'format=xlsx',
    );
    expect(toDirectUrl('https://docs.google.com/presentation/d/1AbCdEfGhIjKl/edit')).toContain(
      'format=pdf',
    );
  });

  it('rewrites the legacy open?id= form', () => {
    expect(toDirectUrl('https://drive.google.com/open?id=1AbCdEfGhIjKlMnO')).toBe(
      'https://drive.google.com/uc?export=download&id=1AbCdEfGhIjKlMnO',
    );
  });

  it('leaves an ordinary URL alone', () => {
    const url = 'https://ministry.gov.uz/files/tor.pdf';
    expect(toDirectUrl(url)).toBe(url);
  });

  it('does not rewrite look-alike hosts or a Drive path mentioned in a query', () => {
    const lookalike = 'https://evilgoogle.com/open?id=1AbCdEfGhIjKlMnO';
    const mention = 'https://example.com/?next=drive.google.com/file/d/1AbCdEfGhIjKlMnO';
    expect(toDirectUrl(lookalike)).toBe(lookalike);
    expect(toDirectUrl(mention)).toBe(mention);
  });
});
