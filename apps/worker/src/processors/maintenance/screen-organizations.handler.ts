import { vendorCapabilitySchema, type VendorCapability } from '@pintell/contracts';
import type { Database } from '@pintell/db';
import {
  organizations,
  sanctionsEntries,
  sanctionsScreenings,
  vendorProfiles,
} from '@pintell/db/schema';
import {
  profileNames,
  type SanctionsEntry,
  type ScreeningMatch,
  screenNames,
} from '@pintell/domain/compliance';
import type { JobPayload } from '@pintell/jobs';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';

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

export abstract class ScreeningStore {
  abstract entries(): Promise<SanctionsEntry[]>;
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
    const entries = await this.store.entries();
    if (entries.length === 0) {
      return { screened: 0, skipped: 'no sanctions list stored yet' };
    }
    const now = this.clock.now();
    const today = now.toISOString().slice(0, 10);
    const sources = [
      ...new Set(entries.map((entry) => SOURCE_NAMES[entry.source] ?? entry.source)),
    ];
    const rows = (await this.store.organizations(payload.organizationId)).map(
      (organization): ScreeningWrite => {
        const names = profileNames(organization.name, organization.capability);
        const matches = screenNames(names, entries, today);
        return {
          organizationId: organization.organizationId,
          result: matches.length === 0 ? 'no_match' : 'possible_match',
          matches,
          sources,
          names,
          checkedAt: now,
        };
      },
    );
    await this.store.save(rows);
    return {
      screened: rows.length,
      possibleMatches: rows.filter((row) => row.result === 'possible_match').length,
    };
  }
}
