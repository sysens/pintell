import { Module } from '@nestjs/common';

import { CatalogModule } from '../catalog/catalog.module.js';
import { CompaniesController, PartnersController } from './companies.controller.js';
import { CompaniesRepository } from './companies.repository.js';
import { CompaniesService } from './companies.service.js';
import { CompanyDetailRepository } from './company-detail.repository.js';
import { PartnersRepository } from './partners.repository.js';
import { PartnersService } from './partners.service.js';

@Module({
  imports: [CatalogModule],
  controllers: [CompaniesController, PartnersController],
  providers: [
    CompaniesRepository,
    CompanyDetailRepository,
    CompaniesService,
    PartnersRepository,
    PartnersService,
  ],
})
export class CompaniesModule {}
