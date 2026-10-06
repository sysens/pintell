import { Module } from '@nestjs/common';

import { EvidenceController } from './evidence.controller.js';
import { EvidenceRepository } from './evidence.repository.js';
import { EvidenceService } from './evidence.service.js';
import { OrganizationController } from './organization.controller.js';
import { OrganizationProfileRepository } from './organization-profile.repository.js';
import { OrganizationProfileService } from './organization-profile.service.js';
import { OrganizationUsageService } from './organization-usage.service.js';

@Module({
  controllers: [OrganizationController, EvidenceController],
  providers: [
    OrganizationProfileRepository,
    OrganizationProfileService,
    OrganizationUsageService,
    EvidenceRepository,
    EvidenceService,
  ],
})
export class OrganizationModule {}
