import { describe, expect, it } from 'vitest';

import type { RawClaim } from './answer.js';
import { type ClaimScanEvent, ClaimStreamScanner } from './claim-scanner.js';

const CLAIMS: RawClaim[] = [
  { text: 'Turnover of USD 22.4 million is required.', sources: [0] },
  {
    text: 'Quotes "inside" and a backslash \\ and a brace } and a bracket ] stay text.',
    sources: [1, 2],
  },
  { text: 'Unicode: O’zbekiston, café, emoji 😀, tab\tnew\nline.', sources: [3] },
  { text: 'A "text" key inside a sentence is not a key: {"text": "x"}.', sources: [0] },
];

function claimsOf(events: ClaimScanEvent[]): RawClaim[] {
  return events.flatMap((event) => (event.type === 'claim' ? [event.claim] : []));
}

function scanInChunks(text: string, sizes: (index: number) => number): ClaimScanEvent[] {
  const scanner = new ClaimStreamScanner();
  const events: ClaimScanEvent[] = [];
  for (let at = 0, step = 0; at < text.length; step += 1) {
    const size = Math.max(1, sizes(step));
    events.push(...scanner.push(text.slice(at, at + size)));
    at += size;
  }
  return events;
}

/** Deterministic pseudo-random chunk sizes, so a failure is reproducible. */
function lcg(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state;
  };
}

describe('ClaimStreamScanner', () => {
  const whole = JSON.stringify({ claims: CLAIMS });
  const pretty = JSON.stringify({ claims: CLAIMS }, null, 2);
  const escapedUnicode = whole.replace(
    /[\u0080-\uffff]/g,
    (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`,
  );

  it('finds every finished claim in a whole answer', () => {
    expect(claimsOf(new ClaimStreamScanner().push(whole))).toEqual(CLAIMS);
  });

  it('gives the same claims whatever the chunk boundaries', () => {
    for (const text of [whole, pretty, escapedUnicode]) {
      for (let size = 1; size <= 13; size += 1) {
        expect(claimsOf(scanInChunks(text, () => size)), `size ${String(size)}`).toEqual(CLAIMS);
      }
      for (let seed = 1; seed <= 25; seed += 1) {
        const next = lcg(seed);
        expect(claimsOf(scanInChunks(text, () => 1 + (next() % 17)))).toEqual(CLAIMS);
      }
    }
  });

  it('survives a split at every single position of the answer', () => {
    for (let cut = 1; cut < escapedUnicode.length; cut += 1) {
      const scanner = new ClaimStreamScanner();
      const events = [
        ...scanner.push(escapedUnicode.slice(0, cut)),
        ...scanner.push(escapedUnicode.slice(cut)),
      ];
      expect(claimsOf(events)).toEqual(CLAIMS);
    }
  });

  it('reports a claim only once its closing brace has arrived', () => {
    const scanner = new ClaimStreamScanner();
    const partial = '{"claims": [{"text": "First.", "sources": [0]}, {"text": "Sec';
    expect(claimsOf(scanner.push(partial))).toEqual([{ text: 'First.', sources: [0] }]);
    expect(claimsOf(scanner.push('ond.", "sources": [1'))).toEqual([]);
    expect(claimsOf(scanner.push(']}]}'))).toEqual([{ text: 'Second.', sources: [1] }]);
  });

  it('reports nothing before the claims array opens', () => {
    const scanner = new ClaimStreamScanner();
    expect(scanner.push('{"cla')).toEqual([]);
    expect(scanner.push('ims"')).toEqual([]);
    expect(scanner.push(': ')).toEqual([]);
  });

  it('drafts the sentence being written, decoded, and never as a finished claim', () => {
    const scanner = new ClaimStreamScanner();
    const events = [
      ...scanner.push('{"claims": [{"sources": [0], "text": "Caf'),
      ...scanner.push('\\u00'),
      ...scanner.push('e9 \\"quoted'),
      ...scanner.push('\\" rest'),
    ];
    const drafts = events.flatMap((event) => (event.type === 'draft' ? [event.text] : []));
    expect(drafts).toEqual(['Caf', 'Café "quoted', 'Café "quoted" rest']);
    expect(events.every((event) => event.type === 'draft' && event.index === 0)).toBe(true);
  });

  it('holds back half of a surrogate pair from the draft', () => {
    const scanner = new ClaimStreamScanner();
    const first = scanner.push('{"claims": [{"text": "Smile \\ud83d');
    expect(first).toEqual([{ type: 'draft', index: 0, text: 'Smile ' }]);
    const second = scanner.push('\\ude00');
    expect(second).toEqual([{ type: 'draft', index: 0, text: 'Smile 😀' }]);
  });

  it('stops drafting once the sentence closes, and numbers claims in order', () => {
    const scanner = new ClaimStreamScanner();
    const events = scanner.push('{"claims": [{"text": "One.", "sources": [0]}, {"text": "Two');
    expect(events).toEqual([
      { type: 'claim', index: 0, claim: { text: 'One.', sources: [0] } },
      { type: 'draft', index: 1, text: 'Two' },
    ]);
    expect(scanner.push('.", "sources"')).toEqual([]);
    expect(scanner.claimsSeen).toBe(1);
  });

  it('reports an object of the wrong shape as malformed, not as a claim', () => {
    const events = new ClaimStreamScanner().push(
      '{"claims": [{"text": 7, "sources": [0]}, {"text": "ok", "sources": []}]}',
    );
    expect(events).toEqual([
      { type: 'malformed', index: 0 },
      { type: 'claim', index: 1, claim: { text: 'ok', sources: [] } },
    ]);
  });

  it('ignores claims-like objects outside the top-level claims array', () => {
    const text =
      '{"note": {"claims": [{"text": "hidden", "sources": [0]}]}, "claims": [{"text": "shown", "sources": [0]}]}';
    expect(claimsOf(new ClaimStreamScanner().push(text))).toEqual([
      { text: 'shown', sources: [0] },
    ]);
  });

  it('handles an empty answer and stops after the object closes', () => {
    const scanner = new ClaimStreamScanner();
    expect(scanner.push('{"claims": []}')).toEqual([]);
    expect(scanner.push('{"claims": [{"text": "late", "sources": [0]}]}')).toEqual([]);
  });
});
