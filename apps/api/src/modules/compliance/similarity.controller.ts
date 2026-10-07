import { Controller, HttpCode, HttpStatus, Param, Post, SerializeOptions } from '@nestjs/common';
import {
  noticeIdSchema,
  type SimilarityRequestResponse,
  similarityRequestResponseSchema,
} from '@pintell/contracts';

import { CurrentPrincipal } from '../../common/auth/auth.decorators.js';
import type { Principal } from '../../common/auth/principal.js';
import { RequireOrganization } from '../../common/authz/access.decorators.js';
import { RateLimit } from '../../common/rate-limit/rate-limit.policies.js';
import { organizationOf } from '../member/active-organization.js';
import { SimilarityService } from './similarity.service.js';

/** The AI similarity check of one tender, asked for by the organization (it spends AI). */
@Controller('tenders')
@RequireOrganization()
export class SimilarityController {
  constructor(private readonly similarity: SimilarityService) {}

  @Post(':id/similarity')
  @HttpCode(HttpStatus.ACCEPTED)
  // Each request may spend model calls: the model-answer budget, not the general one.
  @RateLimit('chat')
  @SerializeOptions({ schema: similarityRequestResponseSchema })
  request(
    @Param('id', { schema: noticeIdSchema }) noticeId: string,
    @CurrentPrincipal() principal: Principal,
  ): Promise<SimilarityRequestResponse> {
    return this.similarity.request(organizationOf(principal), noticeId);
  }
}
