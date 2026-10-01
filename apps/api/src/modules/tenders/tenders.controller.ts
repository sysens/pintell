import { Controller, Get, Param, Query, SerializeOptions } from '@nestjs/common';
import {
  noticeIdSchema,
  type TenderAuthorities,
  type TenderAuthoritiesQuery,
  tenderAuthoritiesQuerySchema,
  tenderAuthoritiesSchema,
  type TenderDetail,
  tenderDetailSchema,
  type TenderFacets,
  type TenderFacetsQuery,
  tenderFacetsQuerySchema,
  tenderFacetsSchema,
  type TenderListQuery,
  tenderListQuerySchema,
  type TenderListResponse,
  tenderListResponseSchema,
  type TenderStats,
  tenderStatsSchema,
} from '@pintell/contracts';

import { OptionalAuth, OptionalPrincipal } from '../../common/auth/auth.decorators.js';
import type { Principal } from '../../common/auth/principal.js';
import { PublicCache } from '../../common/http/cache-control.js';
import { TenderAuthoritiesService } from './tender-authorities.service.js';
import { TenderDetailService } from './tender-detail.service.js';
import { TenderInsightsService } from './tender-insights.service.js';
import { TenderListService } from './tender-list.service.js';

/**
 * The public tender pages (L-57). Anonymous responses are cached at the edge;
 * a signed-in caller always gets `private, no-store` (the interceptor decides
 * by principal), because the detail may carry that organization's data.
 */
@Controller('tenders')
@OptionalAuth()
export class TendersController {
  constructor(
    private readonly lists: TenderListService,
    private readonly insights: TenderInsightsService,
    private readonly details: TenderDetailService,
    private readonly authorityNames: TenderAuthoritiesService,
  ) {}

  @Get()
  @PublicCache({ sMaxAge: 60, staleWhileRevalidate: 300 })
  @SerializeOptions({ schema: tenderListResponseSchema })
  list(
    @Query({ schema: tenderListQuerySchema }) query: TenderListQuery,
  ): Promise<TenderListResponse> {
    return this.lists.list(query);
  }

  @Get('facets')
  @PublicCache({ sMaxAge: 300, staleWhileRevalidate: 600 })
  @SerializeOptions({ schema: tenderFacetsSchema })
  facets(
    @Query({ schema: tenderFacetsQuerySchema }) query: TenderFacetsQuery,
  ): Promise<TenderFacets> {
    return this.insights.facets(query);
  }

  @Get('authorities')
  @PublicCache({ sMaxAge: 300, staleWhileRevalidate: 600 })
  @SerializeOptions({ schema: tenderAuthoritiesSchema })
  authorities(
    @Query({ schema: tenderAuthoritiesQuerySchema }) query: TenderAuthoritiesQuery,
  ): Promise<TenderAuthorities> {
    return this.authorityNames.authorities(query);
  }

  @Get('stats')
  @PublicCache({ sMaxAge: 60, staleWhileRevalidate: 300 })
  @SerializeOptions({ schema: tenderStatsSchema })
  stats(): Promise<TenderStats> {
    return this.insights.stats();
  }

  @Get(':id')
  @PublicCache({ sMaxAge: 60, staleWhileRevalidate: 300 })
  @SerializeOptions({ schema: tenderDetailSchema })
  detail(
    @Param('id', { schema: noticeIdSchema }) id: string,
    @OptionalPrincipal() principal: Principal | null,
  ): Promise<TenderDetail> {
    return this.details.detail(id, principal);
  }
}
