import { profileIssues } from '@pintell/domain/compliance';
import { Injectable } from '@nestjs/common';
import type { Authz } from '@pintell/authz';
import {
  type AccountType,
  accountTypeOf,
  ensureError,
  kindFitsAccountType,
  onboardingAccountType,
  type OrganizationKind,
  vendorCapabilitySchema,
  type VendorProfile,
  type VendorProfileInput,
  vendorSectorSchema,
} from '@pintell/contracts';
import { InjectPinoLogger } from 'nestjs-pino';

import type { Principal } from '../../common/auth/principal.js';
import { AppError } from '../../common/errors/app-error.js';
import type { LogSink } from '../../common/logging/log-sink.js';
import { AuditService, type ClientInfo } from '../../infrastructure/audit/audit.service.js';
import { InjectAuthz } from '../../infrastructure/authz/authz.tokens.js';
import { ClerkDirectory } from '../../infrastructure/clerk/clerk-directory.js';
import { JobsService } from '../../infrastructure/queue/jobs.service.js';
import { EvidenceRepository } from './evidence.repository.js';
import {
  OrganizationProfileRepository,
  type ProfileRow,
} from './organization-profile.repository.js';

const EMPTY_CAPABILITY = { scalars: {}, collections: {} } as const;

/**
 * The contract requires a kind; a never-saved profile has none yet. The editor
 * preselects this and `updatedAt: null` tells the client nothing was declared.
 */
const DEFAULT_KIND = 'firm';

export function toVendorProfile(row: ProfileRow): VendorProfile {
  return {
    organizationId: row.organizationId,
    name: row.name,
    kind: row.kind ?? DEFAULT_KIND,
    country: row.country,
    // Values written by an older release that the current vocabulary dropped are
    // omitted rather than failing the whole profile.
    sectors: (row.sectors ?? []).flatMap((sector) => {
      const parsed = vendorSectorSchema.safeParse(sector);
      return parsed.success ? [parsed.data] : [];
    }),
    countries: row.countries ?? [],
    capability: vendorCapabilitySchema.parse(row.capability ?? EMPTY_CAPABILITY),
    updatedAt: row.updatedAt?.toISOString() ?? null,
  };
}

/**
 * The kind decides the account type (`accountTypeOf`), so a save may change it
 * only within that type: a company between firm and contractor, an expert never.
 * A company can never become `individual`, nor an expert a firm.
 */
export function assertKindFitsAccountType(type: AccountType, next: OrganizationKind): void {
  if (!kindFitsAccountType(next, type)) {
    throw new AppError('invalid', 400, 'The organization type cannot change the account type.', {
      fields: [{ path: 'kind', code: 'account_type' }],
    });
  }
}

/** What a saved profile may not contain (codes outside their lists, evidence not held). */
function assertNoIssues(input: VendorProfileInput, storedEvidence: ReadonlySet<string>): void {
  const issues = profileIssues(input.capability, storedEvidence);
  if (issues.length > 0) {
    throw new AppError('invalid', 422, 'Some profile fields need correcting.', {
      fields: issues.map((issue) => ({ path: issue.path.join('.'), code: issue.code })),
    });
  }
}

function changedFields(before: VendorProfile, after: VendorProfileInput): string[] {
  const fields: (keyof VendorProfileInput)[] = [
    'name',
    'kind',
    'country',
    'sectors',
    'countries',
    'capability',
  ];
  return fields.filter((field) => JSON.stringify(before[field]) !== JSON.stringify(after[field]));
}

/** `GET/PUT /v1/organization/profile` (L-28 profile, L-51 organization data). */
@Injectable()
export class OrganizationProfileService {
  constructor(
    private readonly profiles: OrganizationProfileRepository,
    private readonly directory: ClerkDirectory,
    private readonly audit: AuditService,
    private readonly jobs: JobsService,
    private readonly evidence: EvidenceRepository,
    @InjectAuthz() private readonly authz: Authz,
    @InjectPinoLogger(OrganizationProfileService.name) private readonly logger: LogSink,
  ) {}

  async get(organizationId: string): Promise<VendorProfile> {
    const row = await this.profiles.find(organizationId);
    if (row === null) {
      throw new AppError('organization_required', 403);
    }
    return toVendorProfile(row);
  }

  /**
   * Replaces the whole profile. The name belongs to the Clerk organization, so it
   * is changed there first; if the local write then fails, Clerk's
   * `organization.updated` webhook brings the mirror to the same name.
   */
  async replace(
    principal: Principal,
    organizationId: string,
    input: VendorProfileInput,
    client: ClientInfo,
  ): Promise<VendorProfile> {
    const row = await this.profiles.find(organizationId);
    if (row === null) {
      throw new AppError('organization_required', 403);
    }
    assertKindFitsAccountType(await this.accountType(organizationId, row.kind), input.kind);
    assertNoIssues(input, await this.evidence.storedIds(organizationId));
    const before = toVendorProfile(row);
    if (before.name !== input.name) {
      await this.directory.renameOrganization(organizationId, input.name);
    }
    const changed = changedFields(before, input);

    await this.profiles.transaction(async (tx) => {
      // Again under lock: a document deleted since the check above is refused, not saved.
      assertNoIssues(input, await this.evidence.storedIds(organizationId, tx));
      const { created } = await this.profiles.save(
        {
          organizationId,
          name: input.name,
          kind: input.kind,
          country: input.country,
          sectors: input.sectors,
          countries: input.countries,
          capability: input.capability,
          updatedByUserId: principal.userId,
        },
        tx,
      );
      if (created) {
        // Inside the transaction: without the tuple the profile would be unreachable
        // through `vendor_profile#edit`, so both commit or neither does.
        await this.authz.writeRelationships([
          {
            entity: { type: 'vendor_profile', id: organizationId },
            relation: 'owner',
            subject: { type: 'organization', id: organizationId },
          },
        ]);
      }
      await this.audit.record(
        {
          action: 'organization.profile_update',
          targetType: 'organization',
          targetId: organizationId,
          actorUserId: principal.userId,
          organizationId,
          // Field names only: declared figures are the vendor's business data.
          metadata: { changed, firstSave: created },
          client,
        },
        tx,
      );
    });

    await this.recomputeScores(organizationId);
    return this.get(organizationId);
  }

  /**
   * The organization's account type: its kind once declared; before that, what
   * onboarding recorded in Clerk (a company when nothing was).
   */
  private async accountType(
    organizationId: string,
    kind: OrganizationKind | null,
  ): Promise<AccountType> {
    if (kind !== null) {
      return accountTypeOf(kind);
    }
    const onboarding = (await this.directory.getOrganization(organizationId))?.onboarding ?? null;
    return onboarding === null ? 'company' : onboardingAccountType(onboarding);
  }

  /**
   * Cached readiness scores depend on the profile, and the sanctions screening
   * on the names it holds. Assessments are recomputed on read anyway and the
   * weekly screening runs regardless, so a queue outage delays freshness, not
   * correctness; it is logged instead of failing a save that already committed.
   */
  private async recomputeScores(organizationId: string): Promise<void> {
    try {
      await this.jobs.enqueue('maintenance', 'recompute-scores', { organizationId });
      await this.jobs.enqueue('maintenance', 'screen-organizations', { organizationId });
    } catch (error) {
      this.logger.warn(
        { err: ensureError(error), organizationId },
        'score recomputation or screening not queued after a profile change',
      );
    }
  }
}
