import { Injectable } from '@nestjs/common';
import {
  type BidderRole,
  RADAR_RULES_VERSION,
  radarCodeSchema,
  radarSeveritySchema,
} from '@pintell/contracts';
import type { DatabaseHandle } from '@pintell/db';
import {
  awardBidders,
  contractAwards,
  mirrorState,
  noticeRadars,
  notices,
  sanctionsEntries,
} from '@pintell/db/schema';
import { and, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';

/** The feed the mirror reads (docs/MIRROR.md). */
const MIRROR_ID = 'ifi';
/** The newest awards read for flags; a firm with more shows its latest. */
const AWARDS_READ = 200;

/** What the radar raised on one award, as the JSONB query below returns it. */
const signalsSchema = z
  .array(z.object({ code: radarCodeSchema, severity: radarSeveritySchema }))
  .nullable();
export type AwardSignals = NonNullable<z.infer<typeof signalsSchema>>;

export interface CompanyAwardFlags {
  readonly noticeId: string;
  readonly title: string | null;
  readonly role: BidderRole;
  readonly awardDate: string | null;
  readonly signals: AwardSignals;
}

export interface SanctionListRow {
  readonly id: string;
  readonly name: string;
  readonly nameKey: string;
  readonly aliases: string[];
  readonly source: string;
  readonly sanctionedBy: string | null;
  readonly country: string | null;
  readonly nationality: string | null;
  readonly practice: string | null;
  readonly from: string | null;
  readonly until: string | null;
  readonly fetchedAt: Date;
}

/** The reads behind a company's radar (docs/RADAR.md); JSONB is validated as it is read. */
@Injectable()
export class CompanyRadarRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  /** The company's latest spelling and country; null for a name on no award. */
  async appearance(nameKey: string): Promise<{ name: string; country: string | null } | null> {
    const [row] = await this.database.db
      .select({ name: awardBidders.name, country: awardBidders.country })
      .from(awardBidders)
      .where(eq(awardBidders.nameKey, nameKey))
      .orderBy(desc(awardBidders.id))
      .limit(1);
    return row ?? null;
  }

  async sanctionList(): Promise<{
    rows: SanctionListRow[];
    mirror: { cursorMode: string | null; caughtUpAt: Date | null } | null;
  }> {
    const [rows, [mirror]] = await Promise.all([
      this.database.db
        .select({
          id: sanctionsEntries.id,
          name: sanctionsEntries.name,
          nameKey: sanctionsEntries.nameKey,
          aliases: sanctionsEntries.aliases,
          source: sanctionsEntries.source,
          sanctionedBy: sanctionsEntries.sanctionedBy,
          country: sanctionsEntries.country,
          nationality: sanctionsEntries.nationality,
          practice: sanctionsEntries.practice,
          from: sanctionsEntries.fromDate,
          until: sanctionsEntries.untilDate,
          fetchedAt: sanctionsEntries.fetchedAt,
        })
        .from(sanctionsEntries),
      this.database.db
        .select({ cursorMode: mirrorState.cursorMode, caughtUpAt: mirrorState.caughtUpAt })
        .from(mirrorState)
        .where(eq(mirrorState.id, MIRROR_ID)),
    ]);
    return { rows, mirror: mirror ?? null };
  }

  /**
   * The company's newest awards that hold a radar result under the current
   * rules, each with the award checks that raised something (code and level
   * only: the findings stay on the tender page).
   */
  async awardFlags(nameKey: string): Promise<CompanyAwardFlags[]> {
    const signals = sql<
      readonly { code: string; severity: string }[] | null
    >`(select jsonb_agg(jsonb_build_object('code', r->>'code', 'severity', r->>'severity')) from jsonb_array_elements(${noticeRadars.results}) r where r->>'scope' = 'award' and r->>'outcome' = 'signal')`;
    const rows = await this.database.db
      .select({
        noticeId: awardBidders.noticeId,
        title: notices.title,
        role: awardBidders.role,
        awardDate: contractAwards.awardDate,
        signals,
      })
      .from(awardBidders)
      .innerJoin(notices, eq(notices.id, awardBidders.noticeId))
      .innerJoin(
        noticeRadars,
        and(
          eq(noticeRadars.noticeId, awardBidders.noticeId),
          eq(noticeRadars.rulesVersion, RADAR_RULES_VERSION),
        ),
      )
      .leftJoin(contractAwards, eq(contractAwards.noticeId, awardBidders.noticeId))
      .where(eq(awardBidders.nameKey, nameKey))
      .orderBy(sql`${contractAwards.awardDate} desc nulls last`, desc(awardBidders.noticeId))
      .limit(AWARDS_READ);
    return rows.map((row) => ({ ...row, signals: signalsSchema.parse(row.signals) ?? [] }));
  }
}
