import { Controller, Get, Param, Query, SerializeOptions } from '@nestjs/common';
import {
  type AwardListQuery,
  awardListQuerySchema,
  type AwardListResponse,
  awardListResponseSchema,
  noticeIdSchema,
  type SimilarAwardsQuery,
  similarAwardsQuerySchema,
  type SimilarAwardsResponse,
  similarAwardsResponseSchema,
} from '@pintell/contracts';

import { RequireOrganization } from '../../common/authz/access.decorators.js';
import { AwardsService } from './awards.service.js';

/** `GET /v1/awards` — the competitor record, members only (L-59). */
@Controller('awards')
@RequireOrganization()
export class AwardsController {
  constructor(private readonly awards: AwardsService) {}

  @Get()
  @SerializeOptions({ schema: awardListResponseSchema })
  list(@Query({ schema: awardListQuerySchema }) query: AwardListQuery): Promise<AwardListResponse> {
    return this.awards.list(query);
  }
}

/** `GET /v1/tenders/:id/similar-awards` — members only (L-39 read side). */
@Controller('tenders')
@RequireOrganization()
export class SimilarAwardsController {
  constructor(private readonly awards: AwardsService) {}

  @Get(':id/similar-awards')
  @SerializeOptions({ schema: similarAwardsResponseSchema })
  similar(
    @Param('id', { schema: noticeIdSchema }) id: string,
    @Query({ schema: similarAwardsQuerySchema }) query: SimilarAwardsQuery,
  ): Promise<SimilarAwardsResponse> {
    return this.awards.similar(id, query.limit);
  }
}
