import { Injectable } from '@nestjs/common';
import {
  type Declaration,
  type OrganizationKind,
  type ScreeningResult,
  type TenderCategory,
  tenderCategorySchema,
  type VendorCapability,
  vendorCapabilitySchema,
} from '@pintell/contracts';
import { type DatabaseHandle, excluded, type Executor } from '@pintell/db';
import {
  declarations,
  organizations,
  sanctionsScreenings,
  vendorProfiles,
} from '@pintell/db/schema';
import { and, eq, inArray, isNull } from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';
import { withRegisteredCountry } from './registered-country.js';

/** The organization as the assessment and the match score read it. */
export interface VendorFacts {
  readonly organizationId: string;
  readonly name: string;
  readonly kind: OrganizationKind | null;
  readonly capability: VendorCapability;
  /** Stored capability that no longer parses: assessed as empty and logged by the caller. */
  readonly invalidCapability: boolean;
  readonly sectors: readonly TenderCategory[];
  readonly countries: readonly string[];
  /** Null until the profile is first saved. */
  readonly profileUpdatedAt: Date | null;
  /** The latest sanctions screening of the organization's names; null before the first. */
  readonly screening: { readonly result: ScreeningResult; readonly checkedAt: Date } | null;
}

/** A stored answer, filed under the criterion it answers (it outlives any one row). */
export interface StoredDeclaration {
  readonly criterionId: string;
  readonly answer: Declaration;
  readonly updatedAt: Date;
}

export interface DeclarationChange {
  /** The criterion answered, and the row the vendor answered it on. */
  readonly criterionId: string;
  readonly requirementId: string;
  /** Null withdraws a previous answer. */
  readonly answer: Declaration | null;
}

const EMPTY_CAPABILITY: VendorCapability = { scalars: {}, collections: {} };

/** Sectors are stored as vendors chose them; only real tender directions can be matched. */
export function parseSectors(stored: readonly string[] | null): TenderCategory[] {
  return (stored ?? []).flatMap((sector) => {
    const parsed = tenderCategorySchema.safeParse(sector.trim().toLowerCase());
    return parsed.success && parsed.data !== 'unknown' ? [parsed.data] : [];
  });
}

@Injectable()
export class VendorRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  transaction<Result>(work: (tx: Executor) => Promise<Result>): Promise<Result> {
    return this.database.db.transaction(work);
  }

  async facts(organizationId: string): Promise<VendorFacts | null> {
    const [row] = await this.database.db
      .select({
        name: organizations.name,
        kind: organizations.kind,
        country: organizations.country,
        capability: vendorProfiles.capability,
        sectors: vendorProfiles.sectors,
        countries: vendorProfiles.countries,
        updatedAt: vendorProfiles.updatedAt,
        screeningResult: sanctionsScreenings.result,
        screenedAt: sanctionsScreenings.checkedAt,
      })
      .from(organizations)
      .leftJoin(vendorProfiles, eq(vendorProfiles.organizationId, organizations.id))
      .leftJoin(sanctionsScreenings, eq(sanctionsScreenings.organizationId, organizations.id))
      .where(and(eq(organizations.id, organizationId), isNull(organizations.deletedAt)))
      .limit(1);
    if (row === undefined) {
      return null;
    }
    const capability = vendorCapabilitySchema.safeParse(row.capability ?? EMPTY_CAPABILITY);
    return {
      organizationId,
      name: row.name,
      kind: row.kind,
      capability: withRegisteredCountry(
        capability.success ? capability.data : EMPTY_CAPABILITY,
        row.country,
        row.kind,
      ),
      invalidCapability: !capability.success,
      sectors: parseSectors(row.sectors),
      countries: row.countries ?? [],
      profileUpdatedAt: row.updatedAt,
      screening:
        row.screeningResult === null || row.screenedAt === null
          ? null
          : { result: row.screeningResult, checkedAt: row.screenedAt },
    };
  }

  /** The organization's answers to the given criteria. */
  async declarations(
    organizationId: string,
    criterionIds: readonly string[],
  ): Promise<StoredDeclaration[]> {
    if (criterionIds.length === 0) {
      return [];
    }
    return this.database.db
      .select({
        criterionId: declarations.criterionId,
        answer: declarations.answer,
        updatedAt: declarations.updatedAt,
      })
      .from(declarations)
      .where(
        and(
          eq(declarations.organizationId, organizationId),
          inArray(declarations.criterionId, [...new Set(criterionIds)]),
        ),
      );
  }

  /**
   * Upserts answers and deletes withdrawn ones, keyed by criterion so a
   * re-read of the tender keeps them; ids were checked against the visible rows.
   */
  async saveDeclarations(
    organizationId: string,
    noticeId: string,
    userId: string,
    changes: readonly DeclarationChange[],
    tx: Executor,
  ): Promise<void> {
    const answered = changes.flatMap((change) =>
      change.answer === null
        ? []
        : [
            {
              organizationId,
              noticeId,
              criterionId: change.criterionId,
              requirementId: change.requirementId,
              answer: change.answer,
              updatedByUserId: userId,
            },
          ],
    );
    const withdrawn = changes
      .filter((change) => change.answer === null)
      .map((change) => change.criterionId);
    if (answered.length > 0) {
      await tx
        .insert(declarations)
        .values(answered)
        .onConflictDoUpdate({
          target: [declarations.organizationId, declarations.criterionId],
          set: {
            answer: excluded(declarations.answer),
            requirementId: excluded(declarations.requirementId),
            updatedByUserId: excluded(declarations.updatedByUserId),
          },
        });
    }
    if (withdrawn.length > 0) {
      await tx
        .delete(declarations)
        .where(
          and(
            eq(declarations.organizationId, organizationId),
            inArray(declarations.criterionId, withdrawn),
          ),
        );
    }
  }
}
