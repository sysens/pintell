import { describe, expect, it } from 'vitest';

import { declarationsBodySchema } from './compliance/assessment.js';
import {
  consoleOrganizationListQuerySchema,
  updateConsoleOrganizationBodySchema,
} from './console/organizations.js';
import { expertInputSchema } from './console/experts.js';
import { categoryImportBodySchema } from './console/pipeline.js';
import { createUploadBodySchema, MAX_UPLOAD_BYTES } from './documents/uploads.js';
import { markNotificationsReadBodySchema, updateSavedSearchBodySchema } from './alerts/alerts.js';
import { API_ROUTES } from './routes/index.js';
import { tenderFiltersSchema, tenderListQuerySchema } from './tenders/filters.js';
import { recommendationsQuerySchema } from './tenders/list.js';

describe('tenderListQuerySchema', () => {
  it('parses the query-string form with defaults', () => {
    const query = tenderListQuerySchema.parse({
      country: 'Uzbekistan',
      category: ['consulting', 'it'],
      hasDocuments: 'true',
      page: '3',
    });
    expect(query).toEqual({
      country: ['Uzbekistan'],
      category: ['consulting', 'it'],
      hasDocuments: true,
      page: 3,
      pageSize: 20,
    });
  });

  it('rejects unknown enum values, deep pages and inverted date ranges', () => {
    expect(tenderListQuerySchema.safeParse({ category: 'roads' }).success).toBe(false);
    expect(tenderListQuerySchema.safeParse({ page: '251' }).success).toBe(false);
    const inverted = tenderListQuerySchema.safeParse({
      deadlineFrom: '2026-05-01',
      deadlineTo: '2026-04-01',
    });
    expect(inverted.success).toBe(false);
    expect(inverted.error?.issues[0]?.path).toEqual(['deadlineTo']);
  });

  it('re-validates stored filters (output form) unchanged', () => {
    const stored = tenderFiltersSchema.parse({
      source: 'adb',
      stage: ['open'],
      hasDocuments: false,
    });
    expect(tenderFiltersSchema.parse(stored)).toEqual(stored);
  });
});

describe('request bodies', () => {
  it('refuses empty PATCH bodies', () => {
    expect(updateSavedSearchBodySchema.safeParse({}).success).toBe(false);
    expect(updateSavedSearchBodySchema.safeParse({ frequency: 'weekly' }).success).toBe(true);
  });

  it('refuses a rejection without a note', () => {
    expect(updateConsoleOrganizationBodySchema.safeParse({ status: 'rejected' }).success).toBe(
      false,
    );
    expect(
      updateConsoleOrganizationBodySchema.safeParse({ status: 'rejected', note: 'Not a vendor' })
        .success,
    ).toBe(true);
    expect(updateConsoleOrganizationBodySchema.safeParse({ status: 'pending' }).success).toBe(
      false,
    );
  });

  it('answers each requirement once per declarations request', () => {
    const duplicate = declarationsBodySchema.safeParse({
      declarations: [
        { requirementId: 'r1', answer: 'yes' },
        { requirementId: 'r1', answer: null },
      ],
    });
    expect(duplicate.success).toBe(false);
    const ok = declarationsBodySchema.parse({
      declarations: [{ requirementId: 'r1', answer: null }],
    });
    expect(ok.jointVenture).toBe(false);
  });

  it('bounds uploads by type, size and file name', () => {
    const base = { contentType: 'application/pdf', kind: 'tor', sizeBytes: 1024 };
    expect(createUploadBodySchema.safeParse({ ...base, filename: 'tor.pdf' }).success).toBe(true);
    expect(createUploadBodySchema.safeParse({ ...base, filename: '../tor.pdf' }).success).toBe(
      false,
    );
    expect(
      createUploadBodySchema.safeParse({
        ...base,
        filename: 'a.pdf',
        sizeBytes: MAX_UPLOAD_BYTES + 1,
      }).success,
    ).toBe(false);
    expect(
      createUploadBodySchema.safeParse({
        ...base,
        filename: 'a.exe',
        contentType: 'application/x-msdownload',
      }).success,
    ).toBe(false);
    expect(
      createUploadBodySchema.safeParse({ ...base, filename: 'a.pdf', kind: 'esrs' }).success,
    ).toBe(false);
  });

  it('allows a subcategory only on consulting rows', () => {
    const rows = [{ noticeId: 'OP1', category: 'construction', subcategory: 'audit' }];
    expect(categoryImportBodySchema.safeParse({ rows }).success).toBe(false);
    const parsed = categoryImportBodySchema.parse({ rows: [{ noticeId: 'OP1', category: 'it' }] });
    expect(parsed.rows[0]?.subcategory).toBeNull();
  });

  it('fills expert input defaults and checks date order', () => {
    const expert = expertInputSchema.parse({ fullName: ' Ada Lovelace ', categoryId: 'c1' });
    expect(expert.fullName).toBe('Ada Lovelace');
    expect(expert.experiences).toEqual([]);
    expect(expert.photoKey).toBeNull();
    const inverted = expertInputSchema.safeParse({
      fullName: 'A',
      categoryId: 'c1',
      experiences: [{ startDate: '2020-01-01', endDate: '2019-01-01' }],
    });
    expect(inverted.success).toBe(false);
  });

  it('marks some notifications or all of them', () => {
    expect(markNotificationsReadBodySchema.safeParse({ all: true }).success).toBe(true);
    expect(markNotificationsReadBodySchema.safeParse({ ids: ['n1'] }).success).toBe(true);
    expect(markNotificationsReadBodySchema.safeParse({ all: false }).success).toBe(false);
    expect(markNotificationsReadBodySchema.safeParse({ ids: [] }).success).toBe(false);
  });
});

describe('account-type queries', () => {
  it('narrows recommendations to assignments for individual consultants', () => {
    expect(recommendationsQuerySchema.parse({ audience: 'individual' })).toMatchObject({
      page: 1,
      audience: 'individual',
    });
    expect(recommendationsQuerySchema.parse({}).audience).toBeUndefined();
    expect(recommendationsQuerySchema.safeParse({ audience: 'team' }).success).toBe(false);
  });

  it('filters the console organization list by account type', () => {
    expect(consoleOrganizationListQuerySchema.parse({ accountType: 'expert' }).accountType).toBe(
      'expert',
    );
    expect(consoleOrganizationListQuerySchema.safeParse({ accountType: 'firm' }).success).toBe(
      false,
    );
  });
});

describe('API_ROUTES', () => {
  it('builds versioned paths with encoded segments', () => {
    expect(API_ROUTES.tenders.list).toBe('/v1/tenders');
    expect(API_ROUTES.tenders.detail('OP 1/2')).toBe('/v1/tenders/OP%201%2F2');
    expect(API_ROUTES.tenders.completeUpload('OP1', 'd1')).toBe(
      '/v1/tenders/OP1/uploads/d1/complete',
    );
    expect(API_ROUTES.console.requirementKeys.merge('other:site_visit')).toBe(
      '/v1/console/requirement-keys/other%3Asite_visit/merge',
    );
    expect(API_ROUTES.console.access.roleMember('r1', 'user_1')).toBe(
      '/v1/console/access/roles/r1/members/user_1',
    );
    expect(API_ROUTES.experts.facet('job')).toBe('/v1/experts/facets/job');
  });
});
