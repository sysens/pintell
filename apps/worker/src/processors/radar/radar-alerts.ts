import type { JsonObject, RadarCode, RadarResult } from '@pintell/contracts';
import type { Database } from '@pintell/db';
import {
  complianceScores,
  isClosedByIssuer,
  isOpportunityNotice,
  notices,
  notifications,
  organizationMembers,
  organizations,
  users,
} from '@pintell/db/schema';
import { and, eq, gt, inArray, isNull, sql } from 'drizzle-orm';

import { notificationRow } from '../shared/notifications.js';

const ALERT_TYPE = 'radar_signal';
/** Checks named in one alert; the tender page lists the rest. */
const CODES_NAMED = 5;

/** The checks of a notice and its award that raised a high signal. */
export function highCodes(results: readonly RadarResult[]): RadarCode[] {
  return results
    .filter((result) => result.outcome === 'signal' && result.severity === 'high')
    .map((result) => result.code)
    .slice(0, CODES_NAMED);
}

export interface DueRadarAlert {
  readonly organizationId: string;
  readonly noticeId: string;
  readonly title: string | null;
}

export interface RadarAlertRow {
  readonly userId: string;
  readonly organizationId: string;
  readonly type: string;
  readonly payload: JsonObject;
}

/** Pure: one notification per member of each organization, per tender newly flagged high. */
export function radarAlertRows(
  due: readonly DueRadarAlert[],
  members: readonly { readonly organizationId: string; readonly userId: string }[],
  codes: ReadonlyMap<string, readonly RadarCode[]>,
  now: Date,
): RadarAlertRow[] {
  return due.flatMap((alert) => {
    const named = codes.get(alert.noticeId) ?? [];
    if (named.length === 0) {
      return [];
    }
    const row = notificationRow(
      'radar_signal',
      { noticeId: alert.noticeId, title: alert.title ?? alert.noticeId, codes: [...named] },
      now,
    );
    return members
      .filter((member) => member.organizationId === alert.organizationId)
      .map((member) => ({
        userId: member.userId,
        organizationId: alert.organizationId,
        type: row.type,
        payload: row.payload,
      }));
  });
}

/**
 * Tells the members of each organization that checked an open tender
 * (`compliance_scores`, the same tenders the deadline reminder watches) when
 * the radar raises a high signal on it: once per tender and organization,
 * whichever run first saw it. Returns how many notifications were written.
 */
export async function alertHighSignals(
  db: Database,
  rows: readonly { readonly noticeId: string; readonly results: readonly RadarResult[] }[],
  now: Date,
): Promise<number> {
  const codes = new Map(
    rows.flatMap((row) => {
      const high = highCodes(row.results);
      return high.length === 0 ? [] : [[row.noticeId, high] as const];
    }),
  );
  if (codes.size === 0) {
    return 0;
  }
  const due = await db
    .selectDistinct({
      organizationId: complianceScores.organizationId,
      noticeId: notices.id,
      title: notices.title,
    })
    .from(complianceScores)
    .innerJoin(notices, eq(notices.id, complianceScores.noticeId))
    .innerJoin(organizations, eq(organizations.id, complianceScores.organizationId))
    .where(
      and(
        inArray(notices.id, [...codes.keys()]),
        isOpportunityNotice(),
        sql`not ${isClosedByIssuer()}`,
        gt(notices.deadlineAt, now),
        eq(organizations.status, 'confirmed'),
        isNull(organizations.deletedAt),
        sql`not exists (select 1 from ${notifications} where ${notifications.organizationId} = ${complianceScores.organizationId} and ${notifications.type} = ${ALERT_TYPE} and ${notifications.payload}->>'noticeId' = ${notices.id})`,
      ),
    );
  if (due.length === 0) {
    return 0;
  }
  const members = await db
    .select({
      organizationId: organizationMembers.organizationId,
      userId: organizationMembers.userId,
    })
    .from(organizationMembers)
    .innerJoin(users, eq(users.id, organizationMembers.userId))
    .where(
      and(
        inArray(organizationMembers.organizationId, [
          ...new Set(due.map((row) => row.organizationId)),
        ]),
        isNull(users.deletedAt),
      ),
    );
  const inserts = radarAlertRows(due, members, codes, now);
  if (inserts.length > 0) {
    await db.insert(notifications).values(inserts);
  }
  return inserts.length;
}
