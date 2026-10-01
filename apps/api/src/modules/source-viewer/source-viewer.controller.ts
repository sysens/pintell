import { Controller, Get, Param, Query, SerializeOptions } from '@nestjs/common';
import {
  noticeIdSchema,
  type SourceViewerPayload,
  type SourceViewerQuery,
  sourceViewerQuerySchema,
  sourceViewerSchema,
} from '@pintell/contracts';

import { CurrentPrincipal } from '../../common/auth/auth.decorators.js';
import type { Principal } from '../../common/auth/principal.js';
import { RequireOrganization } from '../../common/authz/access.decorators.js';
import { SourceViewerService } from './source-viewer.service.js';

/** `GET /v1/tenders/:id/source?documentId=` — the split view's source pane (members; L-29). */
@Controller('tenders')
@RequireOrganization()
export class SourceViewerController {
  constructor(private readonly viewer: SourceViewerService) {}

  @Get(':id/source')
  @SerializeOptions({ schema: sourceViewerSchema })
  source(
    @Param('id', { schema: noticeIdSchema }) id: string,
    @Query({ schema: sourceViewerQuerySchema }) query: SourceViewerQuery,
    @CurrentPrincipal() principal: Principal,
  ): Promise<SourceViewerPayload> {
    return this.viewer.source(principal, id, query.documentId);
  }
}
