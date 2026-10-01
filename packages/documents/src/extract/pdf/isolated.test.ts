import { describe, expect, it } from 'vitest';

import type { ExtractionOutcome } from '../types.js';
import { extractPdfIsolated } from './isolated.js';

/** A stand-in thread entry: the protocol is what is under test, not pdf.js. */
function thread(body: string): URL {
  const source = `import { parentPort } from 'node:worker_threads';\n${body}`;
  return new URL(`data:text/javascript,${encodeURIComponent(source)}`);
}

/** The detail of a failed outcome; an answer of any other kind fails the test. */
function failureDetail(outcome: ExtractionOutcome): string {
  if (outcome.kind !== 'failed') {
    throw new Error(`expected a failed outcome, got ${outcome.kind}`);
  }
  expect(outcome).toMatchObject({ format: 'pdf', reason: 'malformed' });
  return outcome.detail;
}

const ANSWER: ExtractionOutcome = { kind: 'unsupported', reason: 'answered by the thread' };
const BYTES = new Uint8Array([37, 80, 68, 70]);

describe('extractPdfIsolated', () => {
  it('returns the first answer and outlives the rejections the parser leaves behind', async () => {
    const script = thread(`
      process.on('unhandledRejection', () => undefined);
      parentPort.once('message', () => {
        parentPort.postMessage(${JSON.stringify(ANSWER)});
        void Promise.reject(new Error('Inconsistent generation in XRef'));
      });`);
    await expect(extractPdfIsolated(BYTES, 100, { script })).resolves.toEqual(ANSWER);
  });

  it('turns a parser crash into a malformed file instead of a dead process', async () => {
    const script = thread(`
      parentPort.once('message', () => {
        void Promise.reject(new Error('XRefEntryException before any answer'));
      });`);
    const outcome = await extractPdfIsolated(BYTES, 100, { script });
    expect(failureDetail(outcome)).toContain('XRefEntryException');
  });

  it('abandons a parser that never answers', async () => {
    const script = thread(`
      parentPort.once('message', () => undefined);
      setInterval(() => undefined, 1000);`);
    const outcome = await extractPdfIsolated(BYTES, 100, { script, timeoutMs: 300 });
    expect(failureDetail(outcome)).toContain('300 ms');
  });

  it('reports a thread that exits without answering', async () => {
    const script = thread(`parentPort.once('message', () => process.exit(3));`);
    const outcome = await extractPdfIsolated(BYTES, 100, { script });
    expect(failureDetail(outcome)).toContain('code 3');
  });
});
