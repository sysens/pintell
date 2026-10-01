import { describe, expect, it } from 'vitest';

import {
  classifyActionBodySchema,
  pruneActionBodySchema,
  pruneResultSchema,
  syncActionBodySchema,
  syncRunListQuerySchema,
} from './ingestion.js';
import { reindexActionBodySchema } from './pipeline.js';

describe('console operator actions', () => {
  it('narrows a World Bank sync and upper-cases the method code', () => {
    expect(
      syncActionBodySchema.parse({
        source: 'worldbank',
        country: 'Uzbekistan',
        methodCode: ' qcbs ',
        rows: 50,
      }),
    ).toEqual({
      source: 'worldbank',
      country: 'Uzbekistan',
      methodCode: 'QCBS',
      rows: 50,
      refreshProfiles: false,
    });
    expect(syncActionBodySchema.safeParse({ source: 'adb', methodCode: 'QC BS' }).success).toBe(
      false,
    );
  });

  it('filters sync runs by trigger and error text', () => {
    expect(syncRunListQuerySchema.parse({ trigger: 'startup', q: 'HTTP 503' })).toMatchObject({
      trigger: ['startup'],
      q: 'HTTP 503',
    });
    expect(syncRunListQuerySchema.safeParse({ trigger: 'manual' }).success).toBe(false);
  });

  it('refuses a prune apply that names no dry run', () => {
    expect(pruneActionBodySchema.parse({})).toEqual({ apply: false, keepBlobs: false });
    expect(pruneActionBodySchema.safeParse({ apply: true }).success).toBe(false);
    expect(pruneActionBodySchema.parse({ apply: true, dryRunJobId: 'job-1' }).apply).toBe(true);
  });

  it('reads the prune report and its refusal', () => {
    const report = {
      dryRun: true,
      group: 'cis_plus',
      scanned: 10,
      outOfScope: 2,
      countries: ['India'],
      keepBlobs: false,
    };
    expect(pruneResultSchema.parse(report)).toEqual(report);
    expect(pruneResultSchema.parse({ refused: true, reason: 'unknown_group' })).toEqual({
      refused: true,
      reason: 'unknown_group',
    });
  });

  it('ties notice ids to the selected scope', () => {
    expect(classifyActionBodySchema.safeParse({ scope: 'selected' }).success).toBe(false);
    expect(
      classifyActionBodySchema.safeParse({ scope: 'reclassify', noticeIds: ['OP1'] }).success,
    ).toBe(false);
    expect(classifyActionBodySchema.parse({ scope: 'selected', noticeIds: ['OP1'] })).toEqual({
      scope: 'selected',
      noticeIds: ['OP1'],
      continueUntilDone: false,
      rulesOnly: false,
    });
  });

  it('defaults a re-index to every kind, the whole mirror and a real run', () => {
    expect(reindexActionBodySchema.parse({})).toEqual({
      kind: 'all',
      focus: false,
      dryRun: false,
      continueUntilDone: false,
    });
  });
});
