import { consoleDocumentListQuerySchema } from '@pintell/contracts';
import { and } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it, vi } from 'vitest';

import { silentLog } from '../../../common/logging/log-sink.js';
import { NOW } from '../testing/console-fakes.js';
import { documentRow, noticeRow } from '../testing/content-fixtures.js';
import { toConsoleDocument } from './document-rows.js';
import { documentListConditions } from './explorer-conditions.js';
import { type ExplorerReads, ExplorerService } from './explorer.service.js';

const VIEWER = { userId: 'user_operator' };
const SHARED_LINK = 'https://drive.google.com/file/d/1SeCrEtToKeN/view?usp=sharing';

/** A vendor's private upload by link, whose last fetch was redirected. */
const privateUpload = documentRow({
  id: 'd0000000-0000-4000-8000-000000000002',
  url: SHARED_LINK,
  origin: 'uploaded',
  ownerOrganizationId: 'org_vendor',
  status: 'access_denied',
  lastError: `access_denied: redirect to https://accounts.google.com/ServiceLogin?continue=${encodeURIComponent(SHARED_LINK)}: HTTP 403`,
});
const mirrored = documentRow();

/** Reads these tests never reach. */
const unread = (): Promise<never> => Promise.reject(new Error('not read by these tests'));

function setup(isAdmin: boolean, rows = [mirrored, privateUpload]) {
  const lists: boolean[] = [];
  const reads: ExplorerReads = {
    projects: unread,
    projectCounts: unread,
    project: unread,
    projectNotices: unread,
    projectTeamLeads: unread,
    noticeRuns: unread,
    noticeDocuments: () => Promise.resolve(rows),
    document: () => Promise.resolve(rows.at(-1) ?? null),
    documentRequirements: () => Promise.resolve([]),
    documentList: (_query, searchPrivateLinks) => {
      lists.push(searchPrivateLinks);
      return Promise.resolve({ rows, total: rows.length });
    },
    latestRun: () => Promise.resolve(null),
    noticeRequirementCount: () => Promise.resolve(0),
    noticeExpertPositions: () => Promise.resolve([]),
    noticeAward: () => Promise.resolve(null),
    noticeAwardBidders: () => Promise.resolve([]),
  };
  const isPlatformAdmin = vi.fn(() => Promise.resolve(isAdmin));
  const service = new ExplorerService(
    reads,
    { find: () => Promise.resolve(noticeRow()) },
    { focusGroup: 'cis_plus' },
    silentLog,
    { isPlatformAdmin },
  );
  return { service, isPlatformAdmin, lists };
}

describe('private upload links in the console', () => {
  it('show an operator that a link exists, never the link or a redirect that carries it', async () => {
    const { service } = setup(false);
    const { document } = await service.document(privateUpload.id, VIEWER);
    expect(document.url).toBeNull();
    expect(document.lastError).toBe(
      'access_denied: redirect to https://accounts.google.com: HTTP 403',
    );
    const page = await service.documents(consoleDocumentListQuerySchema.parse({}), VIEWER);
    expect(page.items.map((item) => item.url)).toEqual([mirrored.url, null]);
    const notice = await service.notice('OP00312345', VIEWER, NOW);
    expect(JSON.stringify(notice)).not.toContain('SeCrEtToKeN');
  });

  it('show a platform admin the link in full', async () => {
    const { service } = setup(true);
    const { document } = await service.document(privateUpload.id, VIEWER);
    expect(document.url).toBe(SHARED_LINK);
    expect(document.lastError).toBe(privateUpload.lastError);
  });

  it('ask Permify only when a private upload is listed or the search may match links', async () => {
    const { service, isPlatformAdmin, lists } = setup(false);
    expect(toConsoleDocument(mirrored, false).url).toBe(mirrored.url);
    await service.documents(consoleDocumentListQuerySchema.parse({ q: 'SeCrEt' }), VIEWER);
    expect(lists).toEqual([false]);
    expect(isPlatformAdmin).toHaveBeenCalledTimes(1);
    const mirroredOnly = setup(false, [mirrored]);
    await mirroredOnly.service.document(mirrored.id, VIEWER);
    await mirroredOnly.service.notice('OP00312345', VIEWER, NOW);
    await mirroredOnly.service.documents(consoleDocumentListQuerySchema.parse({}), VIEWER);
    expect(mirroredOnly.isPlatformAdmin).not.toHaveBeenCalled();
    const admin = setup(true);
    await admin.service.documents(consoleDocumentListQuerySchema.parse({ q: 'SeCrEt' }), VIEWER);
    expect(admin.lists).toEqual([true]);
    expect(admin.isPlatformAdmin).toHaveBeenCalledTimes(1);
  });

  it('match a search against private links only for whoever may read them', () => {
    const dialect = new PgDialect({ casing: 'snake_case' });
    const query = consoleDocumentListQuerySchema.parse({ q: 'SeCrEt' });
    const render = (searchPrivateLinks: boolean): string => {
      const where = and(...documentListConditions(query, searchPrivateLinks));
      return where === undefined ? '' : dialect.sqlToQuery(where).sql;
    };
    expect(render(false)).toContain(
      '("documents"."owner_organization_id" is null and ("documents"."url" ilike $3))',
    );
    expect(render(true)).not.toContain('owner_organization_id');
  });
});
