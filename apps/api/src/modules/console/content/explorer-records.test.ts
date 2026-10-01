import {
  consoleExpertPositionSchema,
  consoleExtractionRunSchema,
  consoleNoticeAwardSchema,
  consoleProjectProfileSchema,
  consoleTeamLeadSchema,
} from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import {
  awardRow,
  bidderRow,
  expertPositionRow,
  projectRow,
  runRow,
  teamLeadRow,
} from './__fixtures__/record-rows.js';
import {
  toConsoleExpertPosition,
  toConsoleExtractionRun,
  toConsoleNoticeAward,
} from './notice-records.js';
import { toConsoleProjectProfile, toConsoleTeamLead } from './project-records.js';

describe('extraction run records', () => {
  it('sends the cost as a number and the run window as instants', () => {
    const run = toConsoleExtractionRun(runRow());
    expect(consoleExtractionRunSchema.parse(run)).toEqual(run);
    expect(run).toMatchObject({
      costUsd: 0.123456,
      startedAt: '2026-09-20T10:00:00.000Z',
      finishedAt: '2026-09-20T10:00:48.000Z',
      requirements: 6,
      expertPositions: 3,
    });
  });

  it('keeps a failed, unfinished private run valid on the wire', () => {
    const run = toConsoleExtractionRun(
      runRow({
        status: 'failed',
        model: null,
        durationMs: -5,
        costUsd: 'NaN',
        error: 'upstream 529',
        ownerOrganizationId: 'org_acme',
        finishedAt: null,
      }),
    );
    expect(consoleExtractionRunSchema.parse(run)).toMatchObject({
      durationMs: 0,
      costUsd: 0,
      finishedAt: null,
      ownerOrganizationId: 'org_acme',
    });
  });
});

describe('expert position records', () => {
  it('names the directory role in every locale, or none when it was not filed', () => {
    const filed = toConsoleExpertPosition(expertPositionRow());
    expect(filed.role).toEqual({
      slug: 'team-leader',
      names: { en: 'Team leader', uz: 'Jamoa rahbari', ru: 'Руководитель группы' },
    });
    const unfiled = toConsoleExpertPosition(
      expertPositionRow({ roleSlug: null, roleNameEn: null, roleNameUz: null, roleNameRu: null }),
    );
    expect(consoleExpertPositionSchema.parse(unfiled).role).toBeNull();
  });
});

describe('award records', () => {
  it('keeps what the notice printed and drops a website that cannot be linked', () => {
    const award = toConsoleNoticeAward(
      awardRow({ currency: 'Kyrgyzstan Som', supplierWebsite: 'javascript:alert(1)' }),
      [bidderRow({ price: 'not a number', jvMembers: ['Acme', ''] })],
    );
    expect(consoleNoticeAwardSchema.parse(award)).toMatchObject({
      currency: 'Kyrgyzstan Som',
      supplierWebsite: null,
      bidOpeningPrice: 1_250_000,
      bidders: [{ role: 'awarded', price: null, jvMembers: ['Acme'] }],
    });
  });

  it('shows an anonymous award without a supplier', () => {
    const award = toConsoleNoticeAward(
      awardRow({ isAnonymous: true, supplierName: null, supplierWebsite: null }),
      [],
    );
    expect(award).toMatchObject({ isAnonymous: true, supplierName: null, bidders: [] });
  });
});

describe('project records', () => {
  it('reads the profile with its fetch bookkeeping and no ESRS when none was mirrored', () => {
    const profile = toConsoleProjectProfile(
      projectRow({ errorCount: 3, lastError: 'HTTP 503', projectUrl: 'javascript:x' }),
    );
    expect(consoleProjectProfileSchema.parse(profile)).toMatchObject({
      esrs: null,
      errorCount: 3,
      lastError: 'HTTP 503',
      projectUrl: null,
      commitmentAmountUsd: null,
    });
  });

  it('titles an untitled ESRS by its report number', () => {
    const profile = toConsoleProjectProfile(
      projectRow({
        esrsReportNo: 'ESRSC01234',
        esrsPdfUrl: 'https://documents.worldbank.org/esrs.pdf',
        esrsDate: '2024-03-01',
      }),
    );
    expect(profile.esrs).toEqual({
      title: 'ESRSC01234',
      reportNo: 'ESRSC01234',
      date: '2024-03-01',
      pdfUrl: 'https://documents.worldbank.org/esrs.pdf',
      pageUrl: null,
    });
  });

  it('tells a derived address from a published one and never sends an unusable one', () => {
    expect(consoleTeamLeadSchema.parse(toConsoleTeamLead(teamLeadRow()))).toMatchObject({
      email: 'jdoe@worldbank.org',
      emailSource: 'pattern',
    });
    expect(
      toConsoleTeamLead(teamLeadRow({ email: `${'x'.repeat(330)}@worldbank.org` })),
    ).toMatchObject({ email: null, emailSource: null });
    expect(toConsoleTeamLead(teamLeadRow({ emailConfidence: 1.4 })).emailConfidence).toBe(1);
  });
});
