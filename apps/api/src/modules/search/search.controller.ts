import { Body, Controller, Get, HttpCode, Post, Query, SerializeOptions } from '@nestjs/common';
import {
  type SearchBody,
  searchBodySchema,
  type SearchResponse,
  searchResponseSchema,
  type SearchSource,
  type SearchSourceQuery,
  searchSourceQuerySchema,
  searchSourceSchema,
} from '@pintell/contracts';

import { CurrentPrincipal } from '../../common/auth/auth.decorators.js';
import type { Principal } from '../../common/auth/principal.js';
import { RequireOrganization } from '../../common/authz/access.decorators.js';
import { organizationOf } from '../member/active-organization.js';
import { SearchService } from './search.service.js';

@Controller('search')
@RequireOrganization()
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  /** A POST so the question stays out of URLs and access logs; nothing is written. */
  @Post()
  @HttpCode(200)
  @SerializeOptions({ schema: searchResponseSchema })
  search(
    @Body({ schema: searchBodySchema }) body: SearchBody,
    @CurrentPrincipal() principal: Principal,
  ): Promise<SearchResponse> {
    return this.searchService.search(organizationOf(principal), body);
  }

  /** The passage's source text; another organization's private upload is "not found". */
  @Get('source')
  @SerializeOptions({ schema: searchSourceSchema })
  source(
    @Query({ schema: searchSourceQuerySchema }) query: SearchSourceQuery,
    @CurrentPrincipal() principal: Principal,
  ): Promise<SearchSource> {
    return this.searchService.source(organizationOf(principal), query.chunkId);
  }
}
