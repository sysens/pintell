import { describe, expect, it } from 'vitest';

import { VALID_INPUTS } from './__fixtures__/inputs.js';
import { deduplicationId } from './dedupe.js';
import { JOB_DEFINITIONS, JOB_NAMES, type JobInput, type JobName } from './types.js';

function idFor<Name extends JobName>(name: Name, input: JobInput<Name>): string {
  return deduplicationId(name, JOB_DEFINITIONS[name].payload.parse(input));
}

describe('deduplicationId', () => {
  it.each(JOB_NAMES)('%s is deterministic and prefixed with the job name', (name) => {
    const first = idFor(name, VALID_INPUTS[name]);
    expect(first).toBe(idFor(name, VALID_INPUTS[name]));
    expect(first.startsWith(name)).toBe(true);
  });

  it('matches the documented extract-notice shape and ignores layer order', () => {
    const base = { noticeId: 'OP00312345', reason: 'new_notice' } as const;
    expect(idFor('extract-notice', { ...base, layers: ['L3', 'L1', 'L2'] })).toBe(
      'extract-notice:OP00312345:L1-L2-L3:normal',
    );
    expect(idFor('extract-notice', { ...base, layers: ['L1', 'L2', 'L3'] })).toBe(
      idFor('extract-notice', { ...base, layers: ['L2', 'L3', 'L1', 'L1'] }),
    );
  });

  it('separates forced runs, different layer sets and new documents, but not other reasons', () => {
    const base = { noticeId: 'n1', layers: ['L1' as const] };
    const normal = idFor('extract-notice', { ...base, reason: 'schedule' });
    expect(idFor('extract-notice', { ...base, reason: 'operator' })).toBe(normal);
    // New documents gather into one delayed read, which a request never waits behind.
    expect(idFor('extract-notice', { ...base, reason: 'new_document' })).toBe(
      'extract-notice:n1:L1:normal:new-document',
    );
    expect(idFor('extract-notice', { ...base, reason: 'schedule', force: true })).not.toBe(normal);
    expect(
      idFor('extract-notice', { noticeId: 'n1', layers: ['L1', 'L2'], reason: 'schedule' }),
    ).not.toBe(normal);
  });

  it('ignores bookkeeping fields such as the trigger and request id', () => {
    expect(idFor('sync-worldbank', { trigger: 'schedule' })).toBe(
      idFor('sync-worldbank', { trigger: 'operator', pages: 4, requestId: 'r-1' }),
    );
    expect(idFor('sync-worldbank', { trigger: 'operator', country: 'Uzbekistan' })).toBe(
      'sync-worldbank:Uzbekistan:*',
    );
  });

  it('encodes parts so a separator inside an upstream id cannot collide', () => {
    const colon = idFor('fetch-document', { documentId: 'a:b' });
    expect(colon).toBe('fetch-document:a%3Ab');
    expect(idFor('sync-worldbank', { trigger: 'schedule', country: 'ab:cd' })).not.toBe(
      idFor('sync-worldbank', { trigger: 'schedule', country: 'ab', methodCode: 'cd' }),
    );
  });

  it('digests targeted classification independently of id order', () => {
    const forward = idFor('classify', { noticeIds: ['a', 'b', 'c'] });
    expect(idFor('classify', { noticeIds: ['c', 'a', 'b'] })).toBe(forward);
    expect(idFor('classify', { noticeIds: ['a', 'b'] })).not.toBe(forward);
    expect(idFor('classify', {})).toBe('classify:pending:auto:start');
  });

  it('keeps each batch of a classification walk and a rules-only run apart', () => {
    expect(idFor('classify', { scope: 'reclassify', afterId: 'OP9' })).toBe(
      'classify:reclassify:auto:OP9',
    );
    expect(idFor('classify', { rulesOnly: true })).not.toBe(idFor('classify', {}));
  });

  it('keeps a dry run and an applied prune apart', () => {
    expect(idFor('prune-out-of-scope', {})).toBe('prune-out-of-scope:dry-run:delete-blobs');
    expect(idFor('prune-out-of-scope', { apply: true, keepBlobs: true })).toBe(
      'prune-out-of-scope:apply:keep-blobs',
    );
  });

  it('never lets a routine listing walk swallow a forced profile refresh', () => {
    expect(idFor('sync-adb', { trigger: 'schedule' })).toBe('sync-adb:listing');
    expect(idFor('sync-ebrd', { trigger: 'operator', refreshProfiles: true })).toBe(
      'sync-ebrd:refresh',
    );
  });

  it('separates operator walks by scope, mode and cursor', () => {
    expect(idFor('reindex-scope', { kind: 'notices', focus: true, dryRun: true })).toBe(
      'reindex-scope:notices:focus:dry-run:start',
    );
    expect(idFor('recompute-neighbours', { recompute: true, afterId: 'OP5' })).toBe(
      'recompute-neighbours:focus:recompute:OP5',
    );
    expect(idFor('discover-links', { mode: 'fetch' })).toBe('discover-links:fetch');
  });
});
