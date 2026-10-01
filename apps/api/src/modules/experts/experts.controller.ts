import { Controller, Get, Param, Query, SerializeOptions } from '@nestjs/common';
import {
  type Expert,
  type ExpertDirectoryFacetQuery,
  expertDirectoryFacetQuerySchema,
  type ExpertDirectoryQuery,
  expertDirectoryQuerySchema,
  type ExpertFacet,
  type ExpertFacetResponse,
  expertFacetResponseSchema,
  expertFacetSchema,
  type ExpertListResponse,
  expertListResponseSchema,
  expertSchema,
  type ExpertTaxonomy,
  expertTaxonomySchema,
  idSchema,
  type Locale,
  noticeIdSchema,
  type TenderExperts,
  tenderExpertsSchema,
} from '@pintell/contracts';

import { CurrentPrincipal } from '../../common/auth/auth.decorators.js';
import type { Principal } from '../../common/auth/principal.js';
import {
  RequireOrganization,
  RequireOrganizationOrConsoleModule,
} from '../../common/authz/access.decorators.js';
import { RequestLocale } from '../../common/http/locale.js';
import { organizationOf } from '../member/active-organization.js';
import { ExpertsService } from './experts.service.js';
import { TenderExpertsService } from './tender-experts.service.js';

/**
 * The expert directory, read by confirmed members and by operators holding the
 * `experts` console module (the console's directory uses these facets and the
 * taxonomy); writes live in the console.
 */
@Controller('experts')
@RequireOrganizationOrConsoleModule('experts')
export class ExpertsController {
  constructor(private readonly experts: ExpertsService) {}

  @Get()
  @SerializeOptions({ schema: expertListResponseSchema })
  list(
    @Query({ schema: expertDirectoryQuerySchema }) query: ExpertDirectoryQuery,
    @RequestLocale() locale: Locale,
  ): Promise<ExpertListResponse> {
    return this.experts.list(query, locale);
  }

  /** Declared before `:id` so the literal segments are never read as an expert id. */
  @Get('taxonomy')
  @SerializeOptions({ schema: expertTaxonomySchema })
  taxonomy(@RequestLocale() locale: Locale): Promise<ExpertTaxonomy> {
    return this.experts.taxonomy(locale);
  }

  @Get('facets/:facet')
  @SerializeOptions({ schema: expertFacetResponseSchema })
  facet(
    @Param('facet', { schema: expertFacetSchema }) facet: ExpertFacet,
    @Query({ schema: expertDirectoryFacetQuerySchema }) query: ExpertDirectoryFacetQuery,
    @RequestLocale() locale: Locale,
  ): Promise<ExpertFacetResponse> {
    return this.experts.facet(facet, query, locale);
  }

  @Get(':id')
  @SerializeOptions({ schema: expertSchema })
  detail(
    @Param('id', { schema: idSchema }) expertId: string,
    @RequestLocale() locale: Locale,
  ): Promise<Expert> {
    return this.experts.detail(expertId, locale);
  }
}

/** `GET /v1/tenders/:id/experts`: positions the tender names and directory candidates. */
@Controller('tenders')
@RequireOrganization()
export class TenderExpertsController {
  constructor(private readonly panels: TenderExpertsService) {}

  @Get(':id/experts')
  @SerializeOptions({ schema: tenderExpertsSchema })
  panel(
    @Param('id', { schema: noticeIdSchema }) noticeId: string,
    @CurrentPrincipal() principal: Principal,
    @RequestLocale() locale: Locale,
  ): Promise<TenderExperts> {
    return this.panels.panel(organizationOf(principal), noticeId, locale);
  }
}
