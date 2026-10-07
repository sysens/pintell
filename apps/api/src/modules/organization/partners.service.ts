import { Inject, Injectable } from '@nestjs/common';
import {
  MAX_PARTNERS,
  type Partner,
  type PartnerInput,
  type PartnerList,
  vendorCapabilitySchema,
  type VendorCapability,
} from '@pintell/contracts';
import type { Executor } from '@pintell/db';
import { profileIssues } from '@pintell/domain/compliance';

import type { Principal } from '../../common/auth/principal.js';
import { AppError, notFound } from '../../common/errors/app-error.js';
import { AuditService, type ClientInfo } from '../../infrastructure/audit/audit.service.js';
import { EvidenceRepository } from './evidence.repository.js';
import { type PartnerRow, PartnersRepository } from './partners.repository.js';

export type PartnerStore = Pick<
  PartnersRepository,
  'transaction' | 'lockOrganization' | 'list' | 'find' | 'count' | 'create' | 'update' | 'remove'
>;
export type StoredEvidence = Pick<EvidenceRepository, 'storedIds'>;

const EMPTY_CAPABILITY: VendorCapability = { scalars: {}, collections: {} };

export function toPartner(row: PartnerRow): Partner {
  return {
    id: row.id,
    name: row.name,
    country: row.country,
    relationship: row.relationship,
    // A profile an older release stored is shown empty rather than failing the list.
    capability: vendorCapabilitySchema.catch(EMPTY_CAPABILITY).parse(row.capability),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * `/v1/organization/partners` (M3 §4.5): the firms an organization would bid
 * with, in its own profile's vocabulary. The same save rules as the profile:
 * codes from their vocabularies, evidence the organization actually holds.
 */
@Injectable()
export class PartnersService {
  constructor(
    @Inject(PartnersRepository) private readonly store: PartnerStore,
    @Inject(EvidenceRepository) private readonly evidence: StoredEvidence,
    @Inject(AuditService) private readonly audit: Pick<AuditService, 'record'>,
  ) {}

  async list(organizationId: string): Promise<PartnerList> {
    return { items: (await this.store.list(organizationId)).map(toPartner) };
  }

  async create(
    principal: Principal,
    organizationId: string,
    input: PartnerInput,
    client: ClientInfo,
  ): Promise<Partner> {
    const row = await this.store.transaction(async (tx) => {
      // One save at a time per organization: two concurrent creates cannot both pass the cap.
      await this.store.lockOrganization(organizationId, tx);
      if ((await this.store.count(organizationId, tx)) >= MAX_PARTNERS) {
        throw new AppError(
          'conflict',
          409,
          `An organization keeps at most ${MAX_PARTNERS} partners.`,
        );
      }
      await this.#validate(organizationId, input.capability, tx);
      return this.store.create(organizationId, input, tx);
    });
    await this.#audit('partner.create', principal, organizationId, row.id, client);
    return toPartner(row);
  }

  async update(
    principal: Principal,
    organizationId: string,
    id: string,
    input: PartnerInput,
    client: ClientInfo,
    now = new Date(),
  ): Promise<Partner> {
    const row = await this.store.transaction(async (tx) => {
      await this.#validate(organizationId, input.capability, tx);
      return this.store.update(organizationId, id, input, now, tx);
    });
    if (row === null) {
      throw notFound();
    }
    await this.#audit('partner.update', principal, organizationId, id, client);
    return toPartner(row);
  }

  async remove(
    principal: Principal,
    organizationId: string,
    id: string,
    client: ClientInfo,
  ): Promise<void> {
    if (!(await this.store.remove(organizationId, id))) {
      throw notFound();
    }
    await this.#audit('partner.delete', principal, organizationId, id, client);
  }

  /** Inside the save's transaction: the evidence it cites stays locked until it commits. */
  async #validate(
    organizationId: string,
    capability: VendorCapability,
    tx: Executor,
  ): Promise<void> {
    const issues = profileIssues(capability, await this.evidence.storedIds(organizationId, tx));
    if (issues.length > 0) {
      throw new AppError('invalid', 422, 'Some partner fields need correcting.', {
        fields: issues.map((issue) => ({
          path: ['capability', ...issue.path].join('.'),
          code: issue.code,
        })),
      });
    }
  }

  async #audit(
    action: 'partner.create' | 'partner.update' | 'partner.delete',
    principal: Principal,
    organizationId: string,
    id: string,
    client: ClientInfo,
  ): Promise<void> {
    // The partner's facts are the organization's business claims: ids only.
    await this.audit.record({
      action,
      targetType: 'jv_partner',
      targetId: id,
      actorUserId: principal.userId,
      organizationId,
      client,
    });
  }
}
