import { Controller, Get, Param, Query, SerializeOptions } from '@nestjs/common';
import {
  type CompanyDetail,
  type CompanyDetailQuery,
  companyDetailQuerySchema,
  companyDetailSchema,
  type CompanyListQuery,
  companyListQuerySchema,
  type CompanyListResponse,
  companyListResponseSchema,
  noticeIdSchema,
  type PartnersQuery,
  partnersQuerySchema,
  type PartnersResponse,
  partnersResponseSchema,
  slugSchema,
} from '@pintell/contracts';

import { RequireOrganization } from '../../common/authz/access.decorators.js';
import { CompaniesService } from './companies.service.js';
import { PartnersService } from './partners.service.js';

/** The competitor roster, members only (L-59). */
@Controller('companies')
@RequireOrganization()
export class CompaniesController {
  constructor(private readonly companies: CompaniesService) {}

  @Get()
  @SerializeOptions({ schema: companyListResponseSchema })
  list(
    @Query({ schema: companyListQuerySchema }) query: CompanyListQuery,
  ): Promise<CompanyListResponse> {
    return this.companies.list(query);
  }

  @Get(':slug')
  @SerializeOptions({ schema: companyDetailSchema })
  detail(
    @Param('slug', { schema: slugSchema }) slug: string,
    @Query({ schema: companyDetailQuerySchema }) query: CompanyDetailQuery,
  ): Promise<CompanyDetail> {
    return this.companies.detail(slug, query);
  }
}

/** `GET /v1/tenders/:id/partners` — members only (L-63). */
@Controller('tenders')
@RequireOrganization()
export class PartnersController {
  constructor(private readonly partners: PartnersService) {}

  @Get(':id/partners')
  @SerializeOptions({ schema: partnersResponseSchema })
  partnersFor(
    @Param('id', { schema: noticeIdSchema }) id: string,
    @Query({ schema: partnersQuerySchema }) query: PartnersQuery,
  ): Promise<PartnersResponse> {
    return this.partners.suggest(id, query.limit);
  }
}
