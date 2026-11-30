import type { CheckInput, EntityType } from '@pintell/authz';

import type { CacheService, CacheSpec } from '../../../infrastructure/cache/cache.service.js';
import type { PermissionsService } from '../../../infrastructure/authz/permissions.service.js';
import type { NoticeListRow } from '../notice-list.js';

/** A cache that always loads: tests assert on what the service computes, not on Redis. */
export const passthroughCache: Pick<CacheService, 'getOrLoad'> = {
  getOrLoad: <Value>(_spec: CacheSpec<Value>, load: () => Promise<Value>): Promise<Value> => load(),
};

/** Permify as a set of grants, `type:id#permission@user`. */
export class FakePermissions implements Pick<PermissionsService, 'check'> {
  readonly asked: string[] = [];

  constructor(private readonly grants: ReadonlySet<string> = new Set()) {}

  check<Entity extends EntityType>(input: CheckInput<Entity>): Promise<boolean> {
    const key = `${input.entity.type}:${input.entity.id}#${input.permission}@${input.subject.id}`;
    this.asked.push(key);
    return Promise.resolve(this.grants.has(key));
  }
}

/** A list row of an open audit consultancy in Uzbekistan; override what a test varies. */
export function listRow(overrides: Partial<NoticeListRow> = {}): NoticeListRow {
  return {
    id: 'OP00460178',
    source: 'worldbank',
    funderName: null,
    provenance: 'feed',
    noticeType: 'Request for Expression of Interest',
    noticeStatus: 'Open',
    title: 'Audit of project financial statements',
    country: 'Uzbekistan',
    countries: ['Uzbekistan', 'Tajikistan', 'uzbekistan', ''],
    projectId: 'P123456',
    projectName: 'Water Supply Project',
    bidReference: 'UZ-AUDIT-01',
    procurementMethodCode: 'LCS',
    procurementMethodName: 'Least Cost Selection',
    category: 'consulting',
    subcategory: 'audit',
    audience: 'firm',
    kind: 'current',
    sectors: ['finance'],
    estimatedValue: '120000.00',
    currency: 'USD',
    budgetType: 'maximum',
    noticeDate: '2026-09-01',
    plannedOpeningDate: null,
    deadlineAt: new Date('2026-10-01T12:00:00.000Z'),
    deadlineDate: '2026-10-01',
    deadlineTimeRaw: '5:00 PM',
    deadlineTimeZone: 'Asia/Tashkent',
    deadlinePrecision: 'exact',
    contactWebUrl: null,
    sourceUrl: null,
    regionLabel: null,
    projectAmountUsd: '25000000.00',
    hasDocuments: true,
    ...overrides,
  };
}
