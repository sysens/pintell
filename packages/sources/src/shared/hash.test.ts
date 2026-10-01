import { describe, expect, it } from 'vitest';

import { canonicalJson, contentHash, listingHash, sha256Hex } from './hash.js';

describe('contentHash', () => {
  it('is independent of key order', () => {
    expect(contentHash({ a: 1, b: 2 })).toBe(contentHash({ b: 2, a: 1 }));
    expect(contentHash({ outer: { y: [1, 2], x: 'z' } })).toBe(
      contentHash({ outer: { x: 'z', y: [1, 2] } }),
    );
  });

  it('changes with content', () => {
    expect(contentHash({ a: 1 })).not.toBe(contentHash({ a: 2 }));
  });
});

describe('canonicalJson', () => {
  it('writes what json.dumps(sort_keys=True, ensure_ascii=False) writes', () => {
    // Byte-identical output keeps the legacy mirror's stored hashes valid.
    expect(canonicalJson({ b: [1, 'x', null, true], a: { d: 'é', c: 'q"\n' } })).toBe(
      '{"a": {"c": "q\\"\\n", "d": "é"}, "b": [1, "x", null, true]}',
    );
    expect(canonicalJson({})).toBe('{}');
    expect(canonicalJson([])).toBe('[]');
  });

  it('escapes control characters the way both runtimes agree on', () => {
    expect(canonicalJson('\u0001\t')).toBe('"\\u0001\\t"');
  });
});

describe('listingHash', () => {
  it('hashes the row wrapped as the legacy mirror wrapped it', () => {
    const row = { csrn_id: '120545', title: 'T' };
    expect(listingHash(row)).toBe(sha256Hex('{"listing": {"csrn_id": "120545", "title": "T"}}'));
  });
});
