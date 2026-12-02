import { describe, expect, it } from 'vitest';

import { VALID_INPUTS } from './__fixtures__/inputs.js';
import { JOB_DEFINITIONS, JOB_NAMES, type JobName } from './types.js';

function accepts(name: JobName, input: object): boolean {
  return JOB_DEFINITIONS[name].payload.safeParse(input).success;
}

describe('job payload schemas', () => {
  it.each(JOB_NAMES)('%s accepts its minimal valid input', (name) => {
    expect(accepts(name, VALID_INPUTS[name])).toBe(true);
  });

  it.each(JOB_NAMES)('%s accepts an optional request id and rejects a blank one', (name) => {
    expect(
      accepts(name, { ...VALID_INPUTS[name], requestId: '0192f0c1-7d4e-7a31-9c55-5a1b2c3d4e5f' }),
    ).toBe(true);
    expect(accepts(name, { ...VALID_INPUTS[name], requestId: '   ' })).toBe(false);
  });

  it('strips unknown keys instead of failing, for rolling deploys', () => {
    const parsed = JOB_DEFINITIONS['index-notice'].payload.parse({
      noticeId: 'n1',
      addedLater: true,
    });
    expect(parsed).toEqual({ noticeId: 'n1' });
  });

  it('rejects missing and blank identifiers', () => {
    expect(accepts('fetch-document', {})).toBe(false);
    expect(accepts('fetch-document', { documentId: '  ' })).toBe(false);
    expect(accepts('process-upload', { documentId: 'd', organizationId: 'o' })).toBe(false);
    // Without an organization it is an operator's public file; the notice is still required.
    expect(accepts('process-upload', { documentId: 'd', noticeId: 'MAN-1' })).toBe(true);
    // An expert search's document belongs to the search instead of a notice — never to both,
    // and always to the organization that opened it.
    const search = { documentId: 'd', organizationId: 'o', expertSearchId: 's1' };
    expect(accepts('process-upload', search)).toBe(true);
    expect(accepts('process-upload', { ...search, noticeId: 'MAN-1' })).toBe(false);
    expect(accepts('process-upload', { documentId: 'd', expertSearchId: 's1' })).toBe(false);
    expect(accepts('read-expert-search', { searchId: 's1', documentId: 'd' })).toBe(false);
    // A scan is transcribed for the organization that uploaded it, for one purpose,
    // or as a public document, for no one in particular.
    const scan = { documentId: 'd', organizationId: 'o' };
    expect(accepts('transcribe-document', { ...scan, noticeId: 'MAN-1' })).toBe(true);
    expect(accepts('transcribe-document', scan)).toBe(false);
    expect(accepts('transcribe-document', { documentId: 'd' })).toBe(true);
    expect(accepts('transcribe-document', { documentId: 'd', expertSearchId: 's1' })).toBe(false);
    expect(accepts('transcribe-document', { documentId: 'd', noticeId: 'MAN-1' })).toBe(false);
    expect(
      accepts('transcribe-document', { ...scan, noticeId: 'MAN-1', expertSearchId: 's1' }),
    ).toBe(false);
    expect(accepts('operator-new-organization', { organizationId: '' })).toBe(false);
  });

  it('requires an explicit sync trigger from a known set', () => {
    expect(accepts('sync-worldbank', {})).toBe(false);
    expect(accepts('sync-worldbank', { trigger: 'celery-beat' })).toBe(false);
    expect(
      accepts('sync-worldbank', { trigger: 'operator', country: 'Uzbekistan', methodCode: 'QCBS' }),
    ).toBe(true);
    expect(accepts('sync-worldbank', { trigger: 'operator', pages: 0 })).toBe(false);
    expect(accepts('sync-adb', { trigger: 'schedule', pages: 51 })).toBe(false);
  });

  it('normalises extraction layers to pipeline order without duplicates', () => {
    const parsed = JOB_DEFINITIONS['extract-notice'].payload.parse({
      noticeId: 'n1',
      layers: ['L3', 'L1', 'L3'],
      reason: 'operator',
    });
    expect(parsed.layers).toEqual(['L1', 'L3']);
    expect(parsed.force).toBe(false);
  });

  it('rejects empty or unknown extraction layers and unknown reasons', () => {
    const base = { noticeId: 'n1', reason: 'schedule' };
    expect(accepts('extract-notice', { ...base, layers: [] })).toBe(false);
    expect(accepts('extract-notice', { ...base, layers: ['L4'] })).toBe(false);
    expect(accepts('extract-notice', { noticeId: 'n1', layers: ['L1'], reason: 'whim' })).toBe(
      false,
    );
    expect(accepts('extract-notice', { noticeId: 'n1', layers: ['L1'] })).toBe(false);
  });

  it('applies sweep defaults and caps batch sizes', () => {
    expect(JOB_DEFINITIONS.classify.payload.parse({})).toEqual({
      limit: 40,
      scope: 'pending',
      rulesOnly: false,
      continueUntilDone: false,
    });
    expect(JOB_DEFINITIONS['extract-pending'].payload.parse({})).toEqual({
      limit: 25,
      force: false,
    });
    expect(JOB_DEFINITIONS['discover-links'].payload.parse({})).toEqual({
      limit: 500,
      mode: 'all',
      fetchLimit: 100,
    });
    expect(JOB_DEFINITIONS['recompute-neighbours'].payload.parse({})).toEqual({
      everywhere: false,
      recompute: false,
      limit: 200,
      continueUntilDone: false,
    });
    expect(accepts('classify', { limit: 501 })).toBe(false);
    expect(accepts('enrich-websites', { limit: 1.5 })).toBe(false);
  });

  it('rejects duplicate notice ids in a targeted classification', () => {
    expect(accepts('classify', { noticeIds: ['a', 'b'] })).toBe(true);
    expect(accepts('classify', { noticeIds: ['a', 'a'] })).toBe(false);
    expect(accepts('classify', { noticeIds: [] })).toBe(false);
  });

  it('validates project ids, FX dates and award parser versions', () => {
    expect(accepts('sync-project', { projectId: 'P12 3456' })).toBe(false);
    expect(accepts('refresh-fx', { date: '2026-13-01' })).toBe(false);
    expect(accepts('refresh-fx', {})).toBe(true);
    expect(accepts('backfill-fx', {})).toBe(true);
    expect(accepts('backfill-fx', { afterDate: '2015-02-30' })).toBe(false);
    expect(accepts('backfill-fx', { limit: 1001 })).toBe(false);
    expect(accepts('parse-awards', { reparseOlderThanVersion: 3 })).toBe(true);
    expect(accepts('parse-awards', { reparseOlderThanVersion: 0 })).toBe(false);
  });

  it('only digests cadences that deliver something', () => {
    expect(accepts('saved-search-digest', { frequency: 'weekly' })).toBe(true);
    expect(accepts('saved-search-digest', { frequency: 'instant' })).toBe(true);
    expect(accepts('saved-search-digest', { frequency: 'off' })).toBe(false);
  });

  it('keeps destructive maintenance a dry run unless asked', () => {
    expect(JOB_DEFINITIONS['prune-out-of-scope'].payload.parse({})).toEqual({
      apply: false,
      keepBlobs: false,
    });
    expect(accepts('prune-out-of-scope', { apply: 'yes' })).toBe(false);
  });

  it('bounds operator narrowing: rows per page, forced refreshes, scopes', () => {
    expect(accepts('sync-worldbank', { trigger: 'operator', rows: 500 })).toBe(true);
    expect(accepts('sync-worldbank', { trigger: 'operator', rows: 501 })).toBe(false);
    expect(accepts('backfill-slice', { rows: 0 })).toBe(false);
    expect(
      JOB_DEFINITIONS['sync-ebrd'].payload.parse({ trigger: 'operator' }).refreshProfiles,
    ).toBe(false);
    expect(accepts('classify', { scope: 'everything' })).toBe(false);
    expect(accepts('reindex-scope', { kind: 'awards' })).toBe(false);
    expect(accepts('discover-links', { fetchLimit: 1001 })).toBe(false);
  });
});
