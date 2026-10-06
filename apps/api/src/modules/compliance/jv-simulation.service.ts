import { Inject, Injectable } from '@nestjs/common';
import {
  type JvSimulation,
  type Locale,
  vendorCapabilitySchema,
  type VendorCapability,
} from '@pintell/contracts';

import { notFound } from '../../common/errors/app-error.js';
import { PartnersRepository } from '../organization/partners.repository.js';
import { ComplianceContextService } from './compliance-context.service.js';
import { jvOutcome, simulateJv } from './jv-simulation.js';

export type PartnerLookup = Pick<PartnersRepository, 'find'>;

const EMPTY_CAPABILITY: VendorCapability = { scalars: {}, collections: {} };

/**
 * `POST /v1/tenders/:id/jv-simulation` (M3 §4.5): the tender read three ways
 * for the organization and one of its partners, and which reading the tender's
 * own rules make the answer. Nothing is cached: a what-if, like the assessment.
 */
@Injectable()
export class JvSimulationService {
  constructor(
    private readonly contexts: ComplianceContextService,
    @Inject(PartnersRepository) private readonly partners: PartnerLookup,
  ) {}

  async simulate(
    organizationId: string,
    noticeId: string,
    partnerId: string,
    locale: Locale,
    now = new Date(),
  ): Promise<JvSimulation> {
    const partner = await this.partners.find(organizationId, partnerId);
    if (partner === null) {
      throw notFound();
    }
    const context = await this.contexts.load(noticeId, organizationId);
    const capability = vendorCapabilitySchema.catch(EMPTY_CAPABILITY).parse(partner.capability);
    return {
      partnerId: partner.id,
      partnerName: partner.name,
      scenarios: simulateJv(context, { name: partner.name, capability }, locale, now),
      ...jvOutcome(context.notice.tenderRules),
    };
  }
}
