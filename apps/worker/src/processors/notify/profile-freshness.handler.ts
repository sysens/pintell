import { vendorCapabilitySchema, type VendorCapability } from '@pintell/contracts';
import type { Database } from '@pintell/db';
import { notifications, organizations, vendorProfiles } from '@pintell/db/schema';
import { staleFacts } from '@pintell/domain/compliance';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';

import { Clock } from '../../infra/clock.js';
import { DATABASE } from '../../infra/tokens.js';
import type { JobResult } from '../../runtime/handler.js';
import { notificationRow } from '../shared/notifications.js';
import { type ReminderRow, ReminderStore } from './deadline-reminder.handler.js';

const FRESHNESS_TYPE = 'profile_freshness';
/** One reminder a week at most, whatever day the schedule ran last. */
const REMIND_EVERY_DAYS = 6;
const DAY_MS = 86_400_000;
const MAX_ITEMS = 20;

export interface FreshnessCandidate {
  readonly organizationId: string;
  readonly capability: VendorCapability;
}

export abstract class FreshnessStore {
  /** Confirmed organizations with a profile, not reminded since `since`. */
  abstract candidates(since: Date): Promise<FreshnessCandidate[]>;
}

@Injectable()
export class DrizzleFreshnessStore extends FreshnessStore {
  constructor(@Inject(DATABASE) private readonly db: Database) {
    super();
  }

  async candidates(since: Date): Promise<FreshnessCandidate[]> {
    const rows = await this.db
      .select({
        organizationId: vendorProfiles.organizationId,
        capability: vendorProfiles.capability,
      })
      .from(vendorProfiles)
      .innerJoin(organizations, eq(organizations.id, vendorProfiles.organizationId))
      .where(
        and(
          eq(organizations.status, 'confirmed'),
          isNull(organizations.deletedAt),
          // `gt` binds the instant through the column; a raw `Date` in a `sql` template fails on send.
          sql`not exists (select 1 from ${notifications} where ${notifications.organizationId} = ${vendorProfiles.organizationId} and ${notifications.type} = ${FRESHNESS_TYPE} and ${gt(notifications.createdAt, since)})`,
        ),
      );
    // A profile stored before a schema change is skipped, not guessed at.
    return rows.flatMap((row) => {
      const parsed = vendorCapabilitySchema.safeParse(row.capability);
      return parsed.success
        ? [{ organizationId: row.organizationId, capability: parsed.data }]
        : [];
    });
  }
}

/** Pure: one notification per member of each organization whose profile has stale facts. */
export function freshnessRows(
  candidates: readonly FreshnessCandidate[],
  members: readonly { readonly organizationId: string; readonly userId: string }[],
  now: Date,
): ReminderRow[] {
  return candidates.flatMap((candidate) => {
    const items = staleFacts(candidate.capability, now).slice(0, MAX_ITEMS);
    if (items.length === 0) {
      return [];
    }
    const row = notificationRow(FRESHNESS_TYPE, { items }, now);
    return members
      .filter((member) => member.organizationId === candidate.organizationId)
      .map((member) => ({
        userId: member.userId,
        organizationId: candidate.organizationId,
        type: row.type,
        payload: row.payload,
      }));
  });
}

/**
 * The weekly profile reminder (M3 §2 "Yangilanish"): a registration not
 * checked within a month, a certificate past its validity, last year's
 * turnover once statements are due, a contract still "ongoing" after its
 * year. Each holds a verdict at `unknown` until the firm updates it.
 */
@Injectable()
export class ProfileFreshnessHandler {
  constructor(
    private readonly store: FreshnessStore,
    private readonly reminders: ReminderStore,
    private readonly clock: Clock,
  ) {}

  async handle(): Promise<JobResult> {
    const now = this.clock.now();
    const candidates = await this.store.candidates(
      new Date(now.getTime() - REMIND_EVERY_DAYS * DAY_MS),
    );
    const members = await this.reminders.members(
      candidates.map((candidate) => candidate.organizationId),
    );
    const rows = freshnessRows(candidates, members, now);
    await this.reminders.insert(rows);
    return {
      organizations: new Set(rows.map((row) => row.organizationId)).size,
      notifications: rows.length,
    };
  }
}
