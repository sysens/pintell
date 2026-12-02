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
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';
import { type FirmKeys, firmOf } from '../companies/firms.js';

/** The feed the mirror reads (docs/MIRROR.md). */
const MIRROR_ID = 'ifi';
/** The newest awards read for flags; a firm with more shows its latest. */
const AWARDS_READ = 200;
/** Spellings checked against the list, most recent first. */
const SPELLINGS_READ = 10;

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

/** One way the awards print the company. */
export interface CompanySpelling {
  readonly name: string;
  readonly country: string | null;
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

  /** The firm a URL's key belongs to and all its spellings' keys (docs/ARCHITECTURE.md). */
  firm(nameKey: string): Promise<FirmKeys> {
    return firmOf(this.database.db, nameKey);
  }

  /**
   * The company's spellings with their countries, latest first; empty for a
   * name on no award. Each is matched against the list: a listing may carry
   * any of them.
   */
  async spellings(keys: readonly string[]): Promise<CompanySpelling[]> {
    const rows = await this.database.db
      .select({ name: awardBidders.name, country: awardBidders.country })
      .from(awardBidders)
      .where(inArray(awardBidders.nameKey, [...keys]))
      .groupBy(awardBidders.name, awardBidders.country)
      .orderBy(sql`max(${awardBidders.id}) desc`)
      .limit(SPELLINGS_READ);
    return rows;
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
   * The company's newest awards, under any of its spellings, that hold a
   * radar result under the current rules, each with the award checks that
   * raised something (code and level only: the findings stay on the tender
   * page).
   */
  async awardFlags(keys: readonly string[]): Promise<CompanyAwardFlags[]> {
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
      .where(inArray(awardBidders.nameKey, [...keys]))
      .orderBy(sql`${contractAwards.awardDate} desc nulls last`, desc(awardBidders.noticeId))
      .limit(AWARDS_READ);
    return rows.map((row) => ({ ...row, signals: signalsSchema.parse(row.signals) ?? [] }));
  }
}
