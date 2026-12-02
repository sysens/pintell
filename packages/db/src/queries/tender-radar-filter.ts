import { RADAR_RULES_VERSION, type RadarLevelFilter, type RadarSeverity } from '@pintell/contracts';
import { type SQL, sql } from 'drizzle-orm';

import { noticeRadars } from '../schema/radar.js';
import { notices } from '../schema/tenders.js';

/** The levels each radar filter keeps: `medium` means "medium or worse". */
const AT_LEAST: Readonly<Record<RadarLevelFilter, readonly RadarSeverity[]>> = {
  high: ['high'],
  medium: ['high', 'medium'],
};

/** The radar row of `notices.id`, computed under the current rules (docs/RADAR.md). */
function currentRadar(): SQL {
  return sql`${noticeRadars.noticeId} = ${notices.id} and ${noticeRadars.rulesVersion} = ${RADAR_RULES_VERSION}`;
}

/**
 * The most serious level the radar raised on the notice and its award, as a
 * column of a list query over `notices`; null without a current result. A
 * primary-key lookup per row, bounded by the page size.
 */
export function noticeRadarLevel(): SQL<string | null> {
  return sql<
    string | null
  >`(select ${noticeRadars.topSeverity} from ${noticeRadars} where ${currentRadar()})`;
}

/** Notices the radar flagged at least `level` seriously under the current rules. */
export function radarLevelCondition(level: RadarLevelFilter): SQL {
  const levels = sql.join(
    AT_LEAST[level].map((value) => sql`${value}`),
    sql`, `,
  );
  return sql`exists (select 1 from ${noticeRadars} where ${currentRadar()} and ${noticeRadars.topSeverity} in (${levels}))`;
}
