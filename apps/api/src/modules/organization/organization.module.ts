import { Module } from '@nestjs/common';

import { RadarModule } from '../radar/radar.module.js';
import { EvidenceController } from './evidence.controller.js';
import { EvidenceRepository } from './evidence.repository.js';
import { EvidenceService } from './evidence.service.js';
import { OrganizationController } from './organization.controller.js';
import { OrganizationProfileRepository } from './organization-profile.repository.js';
import { OrganizationProfileService } from './organization-profile.service.js';
import { OrganizationUsageService } from './organization-usage.service.js';
import { PartnerScreeningController } from './partner-screening.controller.js';
import { PartnersController } from './partners.controller.js';
import { PartnersRepository } from './partners.repository.js';
import { PartnersService } from './partners.service.js';
import { ScreeningController, ScreeningRepository } from './screening.controller.js';

@Module({
  imports: [RadarModule],
  controllers: [
    OrganizationController,
    EvidenceController,
    PartnersController,
    PartnerScreeningController,
    ScreeningController,
  ],
  providers: [
    OrganizationProfileRepository,
    OrganizationProfileService,
    OrganizationUsageService,
    EvidenceRepository,
    EvidenceService,
    PartnersRepository,
    PartnersService,
    ScreeningRepository,
  ],
})
export class OrganizationModule {}
