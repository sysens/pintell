import {
  type ConsoleVendorProfile,
  countrySchema,
  type OrganizationKind,
  type VendorCapability,
  vendorCapabilitySchema,
  vendorSectorSchema,
} from '@pintell/contracts';
import type { Executor } from '@pintell/db';
import { organizations, users, vendorProfiles } from '@pintell/db/schema';
import { and, eq, isNull } from 'drizzle-orm';

/*
 * The vendor profile as operators read it (legacy admin VendorProfile, now
 * read-only: the declarations are the vendor's, and an operator edit would put
 * words in its mouth). Nothing is defaulted: a profile never saved reads as
 * nothing declared, not as the editor's preselected values.
 */

const EMPTY_CAPABILITY: VendorCapability = { scalars: {}, collections: {} };

export interface VendorProfileRow {
  readonly organizationId: string;
  readonly kind: OrganizationKind | null;
  readonly country: string | null;
  readonly consentedAt: Date | null;
  /** The `vendor_profiles` half is null until the first save. */
  readonly capability: VendorCapability | null;
  readonly sectors: string[] | null;
  readonly countries: string[] | null;
  readonly createdAt: Date | null;
  readonly updatedAt: Date | null;
  readonly updatedById: string | null;
  readonly updatedByName: string | null;
}

/** The profile of a live organization; null when it does not exist or was deleted. */
export async function selectVendorProfile(
  db: Executor,
  organizationId: string,
): Promise<VendorProfileRow | null> {
  const [row] = await db
    .select({
      organizationId: organizations.id,
      kind: organizations.kind,
      country: organizations.country,
      consentedAt: organizations.consentedAt,
      capability: vendorProfiles.capability,
      sectors: vendorProfiles.sectors,
      countries: vendorProfiles.countries,
      createdAt: vendorProfiles.createdAt,
      updatedAt: vendorProfiles.updatedAt,
      updatedById: users.id,
      updatedByName: users.fullName,
    })
    .from(organizations)
    .leftJoin(vendorProfiles, eq(vendorProfiles.organizationId, organizations.id))
    .leftJoin(users, eq(users.id, vendorProfiles.updatedByUserId))
    .where(and(eq(organizations.id, organizationId), isNull(organizations.deletedAt)))
    .limit(1);
  return row ?? null;
}

function countryOf(value: string | null): string | null {
  const parsed = countrySchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/**
 * Sectors and countries a later vocabulary no longer accepts are left out
 * rather than failing the page. The capability was validated on write, so a
 * stored value that no longer parses is a defect and fails loudly.
 */
export function toConsoleVendorProfile(row: VendorProfileRow): ConsoleVendorProfile {
  return {
    organizationId: row.organizationId,
    kind: row.kind,
    country: countryOf(row.country),
    sectors: (row.sectors ?? []).flatMap((sector) => {
      const parsed = vendorSectorSchema.safeParse(sector);
      return parsed.success ? [parsed.data] : [];
    }),
    countries: (row.countries ?? []).flatMap((country) => {
      const parsed = countryOf(country);
      return parsed === null ? [] : [parsed];
    }),
    capability: vendorCapabilitySchema.parse(row.capability ?? EMPTY_CAPABILITY),
    consentedAt: row.consentedAt?.toISOString() ?? null,
    createdAt: row.createdAt?.toISOString() ?? null,
    updatedAt: row.updatedAt?.toISOString() ?? null,
    updatedBy: row.updatedById === null ? null : { id: row.updatedById, name: row.updatedByName },
  };
}
