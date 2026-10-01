import { describe, expect, it } from 'vitest';

import {
  backfillBody,
  classifyBody,
  enrichBody,
  harvestBody,
  neighboursBody,
  noticeIdList,
  optionalCount,
  reindexBody,
  syncBody,
} from './action-bodies';

const SYNC = {
  source: 'worldbank',
  pages: '',
  country: '',
  methodCode: '',
  rows: '',
  refreshProfiles: false,
} as const;

describe('optionalCount', () => {
  it('reads empty as the default and refuses anything but digits', () => {
    expect(optionalCount('  ')).toBeUndefined();
    expect(optionalCount(' 25 ')).toBe(25);
    expect(optionalCount('2.5')).toBeNaN();
    expect(optionalCount('-3')).toBeNaN();
  });
});

describe('syncBody', () => {
  it('narrows a World Bank run and drops what other sources cannot take', () => {
    expect(
      syncBody({ ...SYNC, country: ' Uzbekistan ', methodCode: 'qcbs', rows: '50', pages: '3' }),
    ).toEqual({
      ok: true,
      body: {
        source: 'worldbank',
        pages: 3,
        country: 'Uzbekistan',
        methodCode: 'QCBS',
        rows: 50,
        refreshProfiles: false,
      },
    });
    expect(
      syncBody({ ...SYNC, source: 'ebrd', pages: '9', country: 'X', refreshProfiles: true }),
    ).toEqual({ ok: true, body: { source: 'ebrd', refreshProfiles: true } });
    expect(
      syncBody({ ...SYNC, source: 'aiib', pages: '9', country: 'X', refreshProfiles: true }),
    ).toEqual({ ok: true, body: { source: 'aiib', refreshProfiles: false } });
  });

  it('names the refused field', () => {
    expect(syncBody({ ...SYNC, source: 'adb', pages: '51' })).toEqual({
      ok: false,
      field: 'pages',
    });
    expect(syncBody({ ...SYNC, rows: '501' })).toEqual({ ok: false, field: 'rows' });
    expect(syncBody({ ...SYNC, methodCode: 'QC BS' })).toEqual({ ok: false, field: 'methodCode' });
  });
});

describe('the other action bodies', () => {
  it('backfills one partition with rows per page', () => {
    expect(backfillBody({ partitionKey: ' country:Uzbekistan ', pages: '', rows: '250' })).toEqual({
      ok: true,
      body: { partitionKey: 'country:Uzbekistan', rows: 250 },
    });
  });

  it('refuses enrichment without steps or with a broken limit', () => {
    expect(enrichBody([], '')).toMatchObject({ ok: false, field: 'steps' });
    expect(enrichBody(['classify'], 'x')).toMatchObject({ ok: false, field: 'limit' });
    expect(enrichBody(['classify'], '40')).toEqual({
      ok: true,
      body: { steps: ['classify'], limit: 40 },
    });
  });

  it('sends only the limits of the harvest half that runs', () => {
    expect(harvestBody({ mode: 'fetch', discoverLimit: '900', fetchLimit: '25' })).toEqual({
      ok: true,
      body: { mode: 'fetch', fetchLimit: 25 },
    });
  });

  it('classifies named notices or a scope, rules only after a keyword change', () => {
    expect(noticeIdList('OP1, OP2\nOP1  OP3')).toEqual(['OP1', 'OP2', 'OP3']);
    expect(
      classifyBody({
        scope: 'selected',
        limit: '10',
        continueUntilDone: true,
        rulesOnly: false,
        noticeIds: 'OP1\nOP2',
      }),
    ).toEqual({
      ok: true,
      body: {
        scope: 'selected',
        noticeIds: ['OP1', 'OP2'],
        continueUntilDone: false,
        rulesOnly: false,
      },
    });
    expect(
      classifyBody({
        scope: 'reclassify',
        limit: '',
        continueUntilDone: true,
        rulesOnly: false,
        noticeIds: '',
      }),
    ).toMatchObject({ ok: true, body: { scope: 'reclassify', rulesOnly: true } });
    expect(
      classifyBody({
        scope: 'selected',
        limit: '',
        continueUntilDone: false,
        rulesOnly: false,
        noticeIds: '',
      }),
    ).toEqual({ ok: false, field: 'noticeIds' });
  });

  it('never chains a dry run of the re-index', () => {
    expect(
      reindexBody({
        kind: 'notices',
        focus: true,
        limit: '',
        dryRun: true,
        continueUntilDone: true,
      }),
    ).toEqual({
      ok: true,
      body: { kind: 'notices', focus: true, dryRun: true, continueUntilDone: false },
    });
    expect(
      neighboursBody({
        everywhere: true,
        recompute: false,
        limit: '6000',
        continueUntilDone: false,
      }),
    ).toEqual({ ok: false, field: 'limit' });
  });
});
