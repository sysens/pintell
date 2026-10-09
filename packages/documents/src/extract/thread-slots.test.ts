import { afterEach, describe, expect, it } from 'vitest';

import { runIsolatedThread, transferable } from './thread-runner.js';
import { isolatedParses, setIsolatedParseLimit, Slots } from './thread-slots.js';

/** A stand-in thread entry that answers with the length of the bytes it was sent. */
function echoLength(delayMs = 0): URL {
  const source = `import { parentPort } from 'node:worker_threads';
    parentPort.once('message', (input) => {
      setTimeout(() => parentPort.postMessage(input.bytes.byteLength), ${String(delayMs)});
    });`;
  return new URL(`data:text/javascript,${encodeURIComponent(source)}`);
}

function parse(bytes: Uint8Array, options: { transfer?: boolean; script?: URL } = {}) {
  return runIsolatedThread(
    { script: echoLength(), input: { bytes }, parser: 'the test parser', bytes },
    (): number => -1,
    options,
  );
}

describe('Slots', () => {
  it('lets one holder in at a time and hands the slot on in order', async () => {
    const slots = new Slots(1);
    const first = await slots.acquire();
    const order: string[] = [];
    const second = slots.acquire().then((release) => {
      order.push('second');
      return release;
    });
    const third = slots.acquire().then((release) => {
      order.push('third');
      return release;
    });
    expect(slots.waiting).toBe(2);
    first();
    first();
    (await second)();
    (await third)();
    expect(order).toEqual(['second', 'third']);
    expect(slots.held).toBe(0);
  });

  it('starts waiters at once when the ceiling is raised', async () => {
    const slots = new Slots(1);
    await slots.acquire();
    const waiting = slots.acquire();
    slots.resize(2);
    await expect(waiting).resolves.toBeTypeOf('function');
    expect(slots.held).toBe(2);
    expect(() => {
      slots.resize(0);
    }).toThrow(RangeError);
  });
});

describe('runIsolatedThread', () => {
  afterEach(() => {
    setIsolatedParseLimit(1);
  });

  it('runs one parse per process at a time by default', async () => {
    const bytes = new Uint8Array(8);
    const slow = { script: echoLength(200) };
    const first = runIsolatedThread(
      { script: echoLength(200), input: { bytes }, parser: 'the test parser' },
      (): number => -1,
      slow,
    );
    const second = parse(bytes);
    await Promise.resolve();
    expect(isolatedParses.held).toBe(1);
    expect(isolatedParses.waiting).toBe(1);
    await expect(Promise.all([first, second])).resolves.toEqual([8, 8]);
    expect(isolatedParses.held).toBe(0);
  });

  it('moves bytes the caller handed over instead of copying them', async () => {
    const handedOver = new Uint8Array(new ArrayBuffer(16));
    await expect(parse(handedOver, { transfer: true })).resolves.toBe(16);
    expect(handedOver.byteLength).toBe(0);
    const kept = new Uint8Array(16);
    await expect(parse(kept)).resolves.toBe(16);
    expect(kept.byteLength).toBe(16);
  });

  it('copies a view that shares its buffer, even when asked to move it', async () => {
    const shared = new Uint8Array(32).subarray(8, 24);
    expect(transferable(shared)).toEqual([]);
    await expect(parse(shared, { transfer: true })).resolves.toBe(16);
    expect(shared.byteLength).toBe(16);
  });
});
