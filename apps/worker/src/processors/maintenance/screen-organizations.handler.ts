import { vendorCapabilitySchema, type VendorCapability } from '@pintell/contracts';
import type { Database } from '@pintell/db';
import {
  organizations,
  sanctionsEntries,
  sanctionsScreenings,
  vendorProfiles,
} from '@pintell/db/schema';
import {
  prepareSanctions,
  profileNames,
  type SanctionsEntry,
  screenable,
  type ScreeningMatch,
  screenNames,
} from '@pintell/domain/compliance';
import type { JobPayload } from '@pintell/jobs';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull, max } from 'drizzle-orm';

import { Clock } from '../../infra/clock.js';
import { DATABASE } from '../../infra/tokens.js';
import type { JobResult } from '../../runtime/handler.js';

/** Attribution the lists' licences ask for, shown beside every screening. */
const SOURCE_NAMES: Readonly<Record<string, string>> = {
  idb: 'IDB Open Data — Sanctioned firms and individuals (CC BY 4.0)',
};

const EMPTY_CAPABILITY: VendorCapability = { scalars: {}, collections: {} };

export interface ScreenedOrganization {
  readonly organizationId: string;
  readonly name: string;
  readonly capability: VendorCapability;
}

export interface ScreeningWrite {
  readonly organizationId: string;
  readonly result: 'no_match' | 'possible_match';
  readonly matches: ScreeningMatch[];
  readonly sources: string[];
  readonly names: string[];
  readonly checkedAt: Date;
}

/** A list older than this vouches for nobody: the weekly refresh has been failing. */
const LIST_FRESH_DAYS = 14;
const DAY_MS = 86_400_000;

export abstract class ScreeningStore {
  abstract entries(): Promise<SanctionsEntry[]>;
  /** When the newest stored list was fetched; null before the first. */
  abstract listFetchedAt(): Promise<Date | null>;
  abstract organizations(organizationId: string | undefined): Promise<ScreenedOrganization[]>;
  abstract save(rows: readonly ScreeningWrite[]): Promise<void>;
}

@Injectable()
export class DrizzleScreeningStore extends ScreeningStore {
  constructor(@Inject(DATABASE) private readonly db: Database) {
    super();
  }

  entries(): Promise<SanctionsEntry[]> {
    return this.db
      .select({
        id: sanctionsEntries.id,
        name: sanctionsEntries.name,
        aliases: sanctionsEntries.aliases,
        source: sanctionsEntries.source,
        sanctionedBy: sanctionsEntries.sanctionedBy,
        nationality: sanctionsEntries.nationality,
        until: sanctionsEntries.untilDate,
      })
      .from(sanctionsEntries);
  }

  async listFetchedAt(): Promise<Date | null> {
    const [row] = await this.db
      .select({ fetchedAt: max(sanctionsEntries.fetchedAt) })
      .from(sanctionsEntries);
    return row?.fetchedAt ?? null;
  }

  async organizations(organizationId: string | undefined): Promise<ScreenedOrganization[]> {
    const rows = await this.db
      .select({
        organizationId: organizations.id,
        name: organizations.name,
        capability: vendorProfiles.capability,
      })
      .from(organizations)
      .leftJoin(vendorProfiles, eq(vendorProfiles.organizationId, organizations.id))
      .where(
        and(
          isNull(organizations.deletedAt),
          organizationId === undefined ? undefined : eq(organizations.id, organizationId),
        ),
      );
    return rows.map((row) => ({
      organizationId: row.organizationId,
      name: row.name,
      // A profile an older release stored is screened by the organization's name alone.
      capability: vendorCapabilitySchema.catch(EMPTY_CAPABILITY).parse(row.capability ?? {}),
    }));
  }

  async save(rows: readonly ScreeningWrite[]): Promise<void> {
    for (const row of rows) {
      await this.db
        .insert(sanctionsScreenings)
        .values(row)
        .onConflictDoUpdate({
          target: sanctionsScreenings.organizationId,
          set: {
            result: row.result,
            matches: row.matches,
            sources: row.sources,
            names: row.names,
            checkedAt: row.checkedAt,
          },
        });
    }
  }
}

/**
 * Screens organizations' names against every stored list (M3 §5): weekly
 * after the lists are reloaded, and for one organization after its profile
 * changes. With no list stored yet nothing is written — a "no match" against
 * an empty list would read as a clean record.
 */
@Injectable()
export class ScreenOrganizationsHandler {
  constructor(
    private readonly store: ScreeningStore,
    private readonly clock: Clock,
  ) {}

  async handle(payload: JobPayload<'screen-organizations'>): Promise<JobResult> {
    const now = this.clock.now();
    const fetchedAt = await this.store.listFetchedAt();
    if (fetchedAt === null || now.getTime() - fetchedAt.getTime() > LIST_FRESH_DAYS * DAY_MS) {
      // A clean result against a stale list would read as a fresh "no match".
      return { screened: 0, skipped: 'no current sanctions list' };
    }
    const entries = prepareSanctions(await this.store.entries());
    const today = now.toISOString().slice(0, 10);
    const sources = [
      ...new Set(entries.map(({ entry }) => SOURCE_NAMES[entry.source] ?? entry.source)),
    ];
    const rows = (await this.store.organizations(payload.organizationId)).flatMap(
      (organization): ScreeningWrite[] => {
        const names = profileNames(organization.name, organization.capability);
        if (!screenable(names)) {
          // No name we can read: not screened, rather than screened clean.
          return [];
        }
        const matches = screenNames(names, entries, today);
        return [
          {
            organizationId: organization.organizationId,
            result: matches.length === 0 ? 'no_match' : 'possible_match',
            matches,
            sources,
            names,
            checkedAt: now,
          },
        ];
      },
    );
    await this.store.save(rows);
    return {
      screened: rows.length,
      possibleMatches: rows.filter((row) => row.result === 'possible_match').length,
    };
  }
}
