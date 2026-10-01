import { Module } from '@nestjs/common';

import { OrganizationController } from './organization.controller.js';
import { OrganizationProfileRepository } from './organization-profile.repository.js';
import { OrganizationProfileService } from './organization-profile.service.js';
import { OrganizationUsageService } from './organization-usage.service.js';

@Module({
  controllers: [OrganizationController],
  providers: [OrganizationProfileRepository, OrganizationProfileService, OrganizationUsageService],
})
export class OrganizationModule {}
