import { describe, expect, it, vi } from 'vitest';

import { DeclarationSync, type Answer } from './declaration-sync';

/** What the fake server returns: the stored answers after a write, and its own label. */
interface FakeResult {
  label: string;
  answers: ReadonlyMap<string, Answer>;
}

interface PendingWrite {
  requirementId: string;
  answer: Answer;
  resolve: (result: FakeResult) => void;
  reject: (error: Error) => void;
}

function harness() {
  const writes: PendingWrite[] = [];
  const shown: string[] = [];
  const errors: string[] = [];
  const onStale = vi.fn();
  const write = (requirementId: string, answer: Answer): Promise<FakeResult> =>
    new Promise<FakeResult>((resolve, reject) => {
      writes.push({ requirementId, answer, resolve, reject });
    });
  const sync = new DeclarationSync<FakeResult>({
    readAnswers: (result) => result.answers,
    onResult: (result) => shown.push(result.label),
    onError: (requirementId) => errors.push(requirementId),
    onStale,
    onChange: () => undefined,
  });
  return { sync, write, writes, shown, errors, onStale };
}

function stored(entries: Record<string, Answer>): ReadonlyMap<string, Answer> {
  return new Map(Object.entries(entries));
}

async function flush(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

describe('DeclarationSync', () => {
  it('shows the press at once and keeps it until the server confirms it', async () => {
    const { sync, write, writes } = harness();
    sync.press('r1', 'yes', write);
    expect(sync.answer('r1', null)).toBe('yes');
    expect(sync.saving('r1')).toBe(true);
    writes[0]?.resolve({ label: 'w1', answers: stored({ r1: 'yes' }) });
    await flush();
    expect(sync.saving('r1')).toBe(false);
    // Confirmed and dropped: the stored answer is what shows now.
    expect(sync.answer('r1', 'yes')).toBe('yes');
    expect(sync.answer('r1', null)).toBeNull();
  });

  it('coalesces fast presses on one requirement into one follow-up write with the latest answer', async () => {
    const { sync, write, writes } = harness();
    sync.press('r1', 'yes', write);
    sync.press('r1', 'no', write);
    sync.press('r1', null, write);
    expect(writes).toHaveLength(1);
    expect(sync.answer('r1', null)).toBeNull();
    sync.press('r1', 'no', write);
    expect(sync.answer('r1', 'yes')).toBe('no');

    writes[0]?.resolve({ label: 'w1', answers: stored({ r1: 'yes' }) });
    await flush();
    // The stale confirmation of "yes" must not snap the switch back.
    expect(writes).toHaveLength(2);
    expect(writes[1]?.answer).toBe('no');
    expect(sync.answer('r1', 'yes')).toBe('no');

    writes[1]?.resolve({ label: 'w2', answers: stored({ r1: 'no' }) });
    await flush();
    expect(sync.saving('r1')).toBe(false);
    expect(sync.answer('r1', 'no')).toBe('no');
  });

  it('never lets an older response replace a newer one across requirements', async () => {
    const { sync, write, writes, shown, onStale } = harness();
    sync.press('r1', 'yes', write);
    sync.press('r2', 'no', write);
    expect(writes).toHaveLength(2);
    // The second write answers first and already includes both answers.
    writes[1]?.resolve({ label: 'w2', answers: stored({ r1: null, r2: 'no' }) });
    await flush();
    writes[0]?.resolve({ label: 'w1', answers: stored({ r1: 'yes', r2: null }) });
    await flush();
    expect(shown).toEqual(['w2']);
    // r2 was confirmed by the shown response; r1 is still held optimistically.
    expect(sync.answer('r2', null)).toBeNull();
    expect(sync.answer('r1', null)).toBe('yes');
    // Everything settled with r1 unconfirmed: the page is asked to re-read.
    expect(onStale).toHaveBeenCalledTimes(1);
    sync.reconcile(stored({ r1: 'yes', r2: 'no' }));
    expect(sync.answer('r1', null)).toBeNull();
  });

  it('rolls a failed write back and reports it', async () => {
    const { sync, write, writes, errors } = harness();
    sync.press('r1', 'yes', write);
    writes[0]?.reject(new Error('offline'));
    await flush();
    expect(sync.answer('r1', null)).toBeNull();
    expect(errors).toEqual(['r1']);
  });

  it('sends the newer press when the older write fails instead of rolling back', async () => {
    const { sync, write, writes, errors } = harness();
    sync.press('r1', 'yes', write);
    sync.press('r1', 'no', write);
    writes[0]?.reject(new Error('offline'));
    await flush();
    expect(errors).toEqual([]);
    expect(writes[1]?.answer).toBe('no');
    expect(sync.answer('r1', null)).toBe('no');
  });

  it('is not confirmed by a fresh read that still disagrees', () => {
    const { sync, write } = harness();
    sync.press('r1', 'yes', write);
    sync.reconcile(stored({ r1: null }));
    expect(sync.answer('r1', null)).toBe('yes');
  });
});
