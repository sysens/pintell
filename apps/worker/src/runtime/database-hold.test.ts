import { describe, expect, it } from 'vitest';

import { databaseAnswers, untilDatabaseAnswers } from './database-hold.js';

const pauses = { firstMs: 1, longestMs: 2 };

/** A database whose first `failures` pings are refused. */
function recovering(failures: number) {
  const state = { pings: 0 };
  const ping = (): Promise<void> => {
    state.pings += 1;
    return state.pings > failures ? Promise.resolve() : Promise.reject(new Error('refused'));
  };
  return { state, ping };
}

describe('databaseAnswers', () => {
  it('is true for a ping that resolves and false for one that rejects', async () => {
    expect(await databaseAnswers(() => Promise.resolve())).toBe(true);
    expect(await databaseAnswers(() => Promise.reject(new Error('refused')))).toBe(false);
  });
});

describe('untilDatabaseAnswers', () => {
  it('checks again after each pause until the database answers', async () => {
    const { state, ping } = recovering(3);
    expect(await untilDatabaseAnswers(ping, new AbortController().signal, pauses)).toBe(true);
    expect(state.pings).toBe(4);
  });

  it('waits before the first check, so a slot is never released in the same tick', async () => {
    const { state, ping } = recovering(0);
    const waiting = untilDatabaseAnswers(ping, new AbortController().signal, pauses);
    expect(state.pings).toBe(0);
    expect(await waiting).toBe(true);
  });

  it('stops without another check once the signal aborts', async () => {
    const { state, ping } = recovering(Number.POSITIVE_INFINITY);
    const stop = new AbortController();
    const waiting = untilDatabaseAnswers(ping, stop.signal, { firstMs: 5, longestMs: 5 });
    stop.abort();
    expect(await waiting).toBe(false);
    expect(state.pings).toBe(0);
  });

  it('returns at once for a signal that has already aborted', async () => {
    const { state, ping } = recovering(0);
    expect(await untilDatabaseAnswers(ping, AbortSignal.abort(), pauses)).toBe(false);
    expect(state.pings).toBe(0);
  });
});
