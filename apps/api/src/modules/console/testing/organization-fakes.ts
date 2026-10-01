import { vi } from 'vitest';

import type {
  OrganizationReader,
  OrganizationStore,
} from '../organizations/organization-review.service.js';
import { OrganizationReviewService } from '../organizations/organization-review.service.js';
import type {
  MemberNotification,
  OrganizationRow,
} from '../organizations/organizations.repository.js';
import { toConsoleOrganization } from '../organizations/organizations.service.js';
import { AuditRecorder, FakePermifyOutage, FakeTransactions } from './console-fakes.js';

export const pendingOrganization: OrganizationRow = {
  id: 'org_acme',
  name: 'Acme Consulting',
  slug: 'acme',
  status: 'pending',
  plan: 'trial',
  kind: 'firm',
  country: 'Uzbekistan',
  memberCount: 2,
  tokenLimitOverride: null,
  usedTokens: 0,
  requests: 0,
  createdAt: new Date('2026-09-01T08:00:00Z'),
  reviewedAt: null,
  reviewNote: null,
  reviewerId: null,
  reviewerName: null,
  lastActiveAt: null,
};

export interface ReviewSetupOptions {
  /** Organizations the store holds; the pending Acme row by default. */
  readonly rows?: readonly OrganizationRow[];
  /** Organizations whose Permify attribute write fails. */
  readonly permifyFailsFor?: readonly string[];
}

/**
 * `OrganizationReviewService` over in-memory rows: updates change the rows, and
 * every write (row changes, member notifications, audit entries, Permify
 * attributes, analytics events) is recorded for the assertions.
 */
export function organizationReviewSetup(options: ReviewSetupOptions = {}) {
  const rows = new Map((options.rows ?? [pendingOrganization]).map((row) => [row.id, { ...row }]));
  const failing = new Set(options.permifyFailsFor ?? []);
  const transactions = new FakeTransactions();
  const updates: { id: string; change: object }[] = [];
  const notifications: MemberNotification[] = [];
  const store: OrganizationStore = {
    transaction: transactions.run,
    find: (id) => Promise.resolve(rows.get(id) ?? null),
    update: (id, change) => {
      updates.push({ id, change });
      const row = rows.get(id);
      if (row !== undefined) {
        rows.set(id, {
          ...row,
          status: change.status ?? row.status,
          plan: change.plan ?? row.plan,
          tokenLimitOverride:
            change.tokenLimitOverride === undefined
              ? row.tokenLimitOverride
              : change.tokenLimitOverride,
          reviewNote: change.reviewNote === undefined ? row.reviewNote : change.reviewNote,
        });
      }
      return Promise.resolve();
    },
    notifyMembers: (_id, notification) => {
      notifications.push(notification);
      return Promise.resolve(2);
    },
  };
  const reader: OrganizationReader = {
    detail: (id) => {
      const row = rows.get(id);
      if (row === undefined) {
        throw new Error('no row');
      }
      const summary = toConsoleOrganization(row, { defaultMonthlyTokens: 1000, planLimits: {} });
      return Promise.resolve({ ...summary, reviewNote: row.reviewNote, members: [], usage: [] });
    },
  };
  const writeAttributes = vi.fn(
    (writes: readonly { readonly entity: { readonly id: string } }[]) =>
      writes.some((write) => failing.has(write.entity.id))
        ? Promise.reject(new FakePermifyOutage('Permify writeAttributes failed (unavailable)'))
        : Promise.resolve({ snapToken: 'snap-1' }),
  );
  const clearDecisions = vi.fn();
  const capture = vi.fn();
  const audit = new AuditRecorder();
  const service = new OrganizationReviewService(
    store,
    reader,
    audit,
    { writeAttributes },
    { clearDecisions },
    { capture },
  );
  return {
    service,
    audit,
    rows,
    failing,
    updates,
    notifications,
    writeAttributes,
    clearDecisions,
    capture,
  };
}
