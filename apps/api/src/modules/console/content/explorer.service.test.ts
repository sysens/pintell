import { explorerProjectListQuerySchema } from '@pintell/contracts';
import type { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it, vi } from 'vitest';

import { silentLog } from '../../../common/logging/log-sink.js';
import { NOW } from '../testing/console-fakes.js';
import { documentRow, noticeRow, requirementRow } from '../testing/content-fixtures.js';
import {
  awardRow,
  bidderRow,
  expertPositionRow,
  projectRow,
  runRow,
  teamLeadRow,
} from './__fixtures__/record-rows.js';
import type { LatestRunRow } from './explorer.repository.js';
import {
  type ExplorerReads,
  ExplorerService,
  extractionProgress,
  MAX_NOTICE_RUNS,
} from './explorer.service.js';
import type { NoticeRow } from './notice-rows.js';

const dialect = new PgDialect({ casing: 'snake_case' });

function setup(overrides: Partial<ExplorerReads> = {}, notice: NoticeRow | null = noticeRow()) {
  const scopes: (SQL | null)[] = [];
  const reads: ExplorerReads = {
    projects: (_query, _now, focus) => {
      scopes.push(focus);
      return Promise.resolve({
        rows: [
          {
            projectId: 'P176543',
            name: 'Road rehabilitation',
            country: 'Uzbekistan',
            notices: 4,
            openNotices: 1,
            latestPublishedOn: '2026-09-01',
          },
        ],
        total: 1,
      });
    },
    projectCounts: () =>
      Promise.resolve({
        documents: new Map([['P176543', 3]]),
        requirements: new Map(),
      }),
    project: () => Promise.resolve(projectRow()),
    projectNotices: () => Promise.resolve([]),
    projectTeamLeads: () => Promise.resolve([teamLeadRow()]),
    latestRun: () => Promise.resolve(null),
    noticeRuns: () => Promise.resolve([runRow()]),
    noticeDocuments: () => Promise.resolve([documentRow()]),
    noticeRequirementCount: () => Promise.resolve(2),
    noticeExpertPositions: () => Promise.resolve([expertPositionRow()]),
    noticeAward: () => Promise.resolve(null),
    noticeAwardBidders: () => Promise.resolve([]),
    document: () => Promise.resolve(documentRow()),
    documentRequirements: () => Promise.resolve([requirementRow()]),
    documentList: () => Promise.resolve({ rows: [documentRow()], total: 41 }),
    ...overrides,
  };
  const warn = vi.fn();
  const service = new ExplorerService(
    reads,
    { find: () => Promise.resolve(notice) },
    { focusGroup: 'cis_plus' },
    { ...silentLog, warn },
    { isPlatformAdmin: () => Promise.resolve(false) },
  );
  return { service, scopes, warn };
}

const VIEWER = { userId: 'user_operator' };

describe('ExplorerService.projects', () => {
  it('lists the focus scope by default and merges the per-project counts', async () => {
    const { service, scopes } = setup();
    const page = await service.projects(explorerProjectListQuerySchema.parse({}), NOW);
    expect(page.items).toEqual([
      {
        projectId: 'P176543',
        name: 'Road rehabilitation',
        country: 'Uzbekistan',
        notices: 4,
        openNotices: 1,
        documents: 3,
        requirements: 0,
        latestPublishedOn: '2026-09-01',
      },
    ]);
    const focus = scopes[0];
    if (focus === undefined || focus === null) {
      throw new Error('the focus scope was not applied');
    }
    const rendered = dialect.sqlToQuery(focus);
    expect(rendered.sql).toContain('"notices"."project_id" in (select "notices"."project_id"');
    expect(rendered.params).toContain('Uzbekistan');
  });

  it('lists every project with scope=all', async () => {
    const { service, scopes } = setup();
    await service.projects(explorerProjectListQuerySchema.parse({ scope: 'all' }), NOW);
    expect(scopes).toEqual([null]);
  });
});

describe('ExplorerService drill-down', () => {
  it('is 404 for a project nothing names', async () => {
    const { service } = setup({ project: () => Promise.resolve(null) });
    await expect(service.project('P000001', NOW)).rejects.toMatchObject({ code: 'not_found' });
  });

  it('keeps a project known only from its notices, with each notice staged', async () => {
    const { service } = setup({
      project: () => Promise.resolve(null),
      projectNotices: () =>
        Promise.resolve([
          {
            noticeId: 'OP00312345',
            title: null,
            noticeType: 'Invitation for Bids',
            noticeStatus: null,
            deadlineAt: new Date('2026-10-01T12:00:00Z'),
            publishedOn: '2026-09-01',
            deadlineDate: '2026-10-01',
            requirements: 2,
            documents: 1,
          },
        ]),
    });
    const project = await service.project('P176543', NOW);
    expect(project.name).toBeNull();
    expect(project.notices[0]).toMatchObject({ title: '', stage: 'open', documents: 1 });
  });

  it('reads a notice with its extraction progress and documents', async () => {
    const run: LatestRunRow = { layers: ['L1', 'L2'], status: 'ok', createdAt: NOW };
    const { service } = setup({ latestRun: () => Promise.resolve(run) });
    const detail = await service.notice('OP00312345', VIEWER, NOW);
    expect(detail.extraction).toEqual({
      state: 'done',
      layers: ['L1', 'L2'],
      lastRunAt: NOW.toISOString(),
    });
    expect(detail.documents.map((document) => document.stage)).toEqual(['ready']);
    expect(detail.requirements).toBe(2);
  });

  it('drops a requirement whose stored expression no longer parses, and logs it', async () => {
    const broken = requirementRow({ id: 'r-broken', expression: { kind: 'nonsense' } });
    const { service, warn } = setup({
      documentRequirements: () => Promise.resolve([requirementRow(), broken]),
    });
    const detail = await service.document('d0000000-0000-4000-8000-000000000001', VIEWER);
    expect(detail.requirements).toHaveLength(1);
    expect(warn).toHaveBeenCalledWith({ requirementId: 'r-broken' }, expect.any(String));
  });

  it('is 404 for a document that does not exist', async () => {
    const { service } = setup({ document: () => Promise.resolve(null) });
    await expect(service.document('d-missing', VIEWER)).rejects.toMatchObject({
      code: 'not_found',
    });
  });

  it('pages the documents list with an exact total', async () => {
    const { service } = setup();
    const page = await service.documents({ page: 2, pageSize: 25 }, VIEWER);
    expect(page).toMatchObject({ page: 2, total: 41, totalIsEstimate: false });
  });
});

describe('ExplorerService records', () => {
  it('shows the mirrored project profile and its team leads in published order', async () => {
    const { service } = setup({
      projectTeamLeads: () =>
        Promise.resolve([
          teamLeadRow(),
          teamLeadRow({ slug: 'john-roe', name: 'John Roe', emailSource: 'verified' }),
        ]),
    });
    const project = await service.project('P176543', NOW);
    expect(project.profile).toMatchObject({
      status: 'Active',
      totalAmountUsd: 20_000_000,
      sectors: ['Roads'],
      fetchedAt: NOW.toISOString(),
    });
    expect(project.teamLeads.map((lead) => [lead.name, lead.emailSource])).toEqual([
      ['Jane Doe', 'pattern'],
      ['John Roe', 'verified'],
    ]);
  });

  it('has no profile for a project known only from its notices', async () => {
    const { service } = setup({
      project: () => Promise.resolve(null),
      projectTeamLeads: () => Promise.resolve([]),
      projectNotices: () =>
        Promise.resolve([
          {
            noticeId: 'OP00312345',
            title: 'Supervision',
            noticeType: 'Request for Expression of Interest',
            noticeStatus: null,
            deadlineAt: null,
            publishedOn: null,
            deadlineDate: null,
            requirements: 0,
            documents: 0,
          },
        ]),
    });
    const project = await service.project('P176543', NOW);
    expect(project.profile).toBeNull();
    expect(project.teamLeads).toEqual([]);
  });

  it('reads the expert positions of a notice and no award when none was parsed', async () => {
    const { service } = setup({
      noticeExpertPositions: () =>
        Promise.resolve([expertPositionRow(), expertPositionRow({ id: 'e2', roleSlug: null })]),
    });
    const detail = await service.notice('OP00312345', VIEWER, NOW);
    expect(detail.award).toBeNull();
    expect(detail.expertPositions.map((position) => position.role?.slug ?? null)).toEqual([
      'team-leader',
      null,
    ]);
  });

  it('reads the parsed award with its bidders in the order the query gave them', async () => {
    const { service } = setup({
      noticeAward: () => Promise.resolve(awardRow()),
      noticeAwardBidders: () =>
        Promise.resolve([
          bidderRow(),
          bidderRow({ role: 'evaluated', name: 'Beta JV', jvMembers: ['Beta', ' ', 'Gamma'] }),
          bidderRow({ role: 'rejected', name: 'Delta', price: null, rejectionReason: 'Late' }),
        ]),
    });
    const { award } = await service.notice('OP00312345', VIEWER, NOW);
    expect(award?.contractPrice).toBe(1_150_000);
    expect(award?.bidders.map((bidder) => `${bidder.role}:${bidder.name}`)).toEqual([
      'awarded:Acme Roads LLC',
      'evaluated:Beta JV',
      'rejected:Delta',
    ]);
    expect(award?.bidders[1]?.jvMembers).toEqual(['Beta', 'Gamma']);
    expect(award?.bidders[2]).toMatchObject({ price: null, rejectionReason: 'Late' });
  });

  it('lists the run history and says when older runs were cut', async () => {
    const limits: number[] = [];
    const rows = Array.from({ length: MAX_NOTICE_RUNS + 1 }, (_, index) =>
      runRow({ id: `run-${String(index)}` }),
    );
    const { service } = setup({
      noticeRuns: (_id, limit) => {
        limits.push(limit);
        return Promise.resolve(rows.slice(0, limit));
      },
    });
    const history = await service.runs('OP00312345');
    expect(limits).toEqual([MAX_NOTICE_RUNS + 1]);
    expect(history.items).toHaveLength(MAX_NOTICE_RUNS);
    expect(history.truncated).toBe(true);
    expect(history.items[0]).toMatchObject({ costUsd: 0.123456, promptVersion: 'v5' });
  });

  it('is 404 for the runs of a notice that does not exist', async () => {
    const { service } = setup({}, null);
    await expect(service.runs('OP00000000')).rejects.toMatchObject({ code: 'not_found' });
  });
});

describe('extractionProgress', () => {
  it('reads no run as none and a failed run as failed', () => {
    expect(extractionProgress(null)).toEqual({ state: 'none', layers: [], lastRunAt: null });
    expect(extractionProgress({ layers: ['L3'], status: 'failed', createdAt: NOW }).state).toBe(
      'failed',
    );
  });
});
