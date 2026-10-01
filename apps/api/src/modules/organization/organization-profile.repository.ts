import { Injectable } from '@nestjs/common';
import type { OrganizationKind, VendorCapability } from '@pintell/contracts';
import { type DatabaseHandle, type Executor, excluded } from '@pintell/db';
import { organizations, vendorProfiles } from '@pintell/db/schema';
import { and, eq, isNull, sql } from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';

export interface ProfileRow {
  readonly organizationId: string;
  readonly name: string;
  readonly kind: OrganizationKind | null;
  readonly country: string | null;
  /** Null until the profile is first saved (no `vendor_profiles` row). */
  readonly capability: VendorCapability | null;
  readonly sectors: string[] | null;
  readonly countries: string[] | null;
  readonly updatedAt: Date | null;
}

export interface ProfileWrite {
  readonly organizationId: string;
  readonly name: string;
  readonly kind: OrganizationKind;
  readonly country: string | null;
  readonly sectors: readonly string[];
  readonly countries: readonly string[];
  readonly capability: VendorCapability;
  readonly updatedByUserId: string;
}

@Injectable()
export class OrganizationProfileRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  transaction<Result>(work: (tx: Executor) => Promise<Result>): Promise<Result> {
    return this.database.db.transaction(work);
  }

  async find(
    organizationId: string,
    executor: Executor = this.database.db,
  ): Promise<ProfileRow | null> {
    const [row] = await executor
      .select({
        organizationId: organizations.id,
        name: organizations.name,
        kind: organizations.kind,
        country: organizations.country,
        capability: vendorProfiles.capability,
        sectors: vendorProfiles.sectors,
        countries: vendorProfiles.countries,
        updatedAt: vendorProfiles.updatedAt,
      })
      .from(organizations)
      .leftJoin(vendorProfiles, eq(vendorProfiles.organizationId, organizations.id))
      .where(and(eq(organizations.id, organizationId), isNull(organizations.deletedAt)))
      .limit(1);
    return row ?? null;
  }

  /**
   * Writes both halves of the profile. `consented_at` is set on the first save only:
   * it evidences when the organization agreed to its declarations being stored.
   * Returns whether the `vendor_profiles` row was created by this call.
   */
  async save(input: ProfileWrite, executor: Executor): Promise<{ readonly created: boolean }> {
    await executor
      .update(organizations)
      .set({
        name: input.name,
        kind: input.kind,
        country: input.country,
        consentedAt: sql`coalesce(${organizations.consentedAt}, now())`,
      })
      .where(eq(organizations.id, input.organizationId));
    const [row] = await executor
      .insert(vendorProfiles)
      .values({
        organizationId: input.organizationId,
        capability: input.capability,
        sectors: [...input.sectors],
        countries: [...input.countries],
        updatedByUserId: input.updatedByUserId,
      })
      .onConflictDoUpdate({
        target: vendorProfiles.organizationId,
        set: {
          capability: excluded(vendorProfiles.capability),
          sectors: excluded(vendorProfiles.sectors),
          countries: excluded(vendorProfiles.countries),
          updatedByUserId: excluded(vendorProfiles.updatedByUserId),
        },
      })
      .returning({ created: sql<boolean>`(xmax = 0)` });
    return { created: row?.created === true };
  }
}
