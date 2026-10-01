import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  SerializeOptions,
} from '@nestjs/common';
import {
  type CreateUploadBody,
  createUploadBodySchema,
  type DocumentState,
  documentStateSchema,
  type ManualNoticeDuplicatesQuery,
  manualNoticeDuplicatesQuerySchema,
  type ManualNoticeDuplicatesResponse,
  manualNoticeDuplicatesResponseSchema,
  type ManualNoticeInput,
  manualNoticeInputSchema,
  type ManualNoticeRecord,
  manualNoticeRecordSchema,
  type ManualNoticeSaved,
  manualNoticeSavedSchema,
  noticeIdSchema,
  type UploadTicket,
  uploadTicketSchema,
} from '@pintell/contracts';

import { RequireConsoleModule } from '../../../common/authz/access.decorators.js';
import { RateLimit } from '../../../common/rate-limit/rate-limit.policies.js';
import { Actor, type ConsoleActor } from '../shared/actor.js';
import { uuidSchema } from '../shared/ids.js';
import { ConsoleUploadsService } from './console-uploads.service.js';
import { ManualNoticeReadsService } from './manual-notice-reads.service.js';
import { ManualNoticesService } from './manual-notices.service.js';

/**
 * Notices operators enter by hand, beside the notices view under the same
 * console module. Registered before `NoticesController`, and its static
 * segments (`duplicates`) are matched before the `:id` routes by the router.
 */
@Controller('console/notices')
@RequireConsoleModule('notices')
export class ManualNoticesController {
  constructor(
    private readonly reads: ManualNoticeReadsService,
    private readonly notices: ManualNoticesService,
    private readonly uploads: ConsoleUploadsService,
  ) {}

  @Get('duplicates')
  @SerializeOptions({ schema: manualNoticeDuplicatesResponseSchema })
  duplicates(
    @Query({ schema: manualNoticeDuplicatesQuerySchema }) query: ManualNoticeDuplicatesQuery,
  ): Promise<ManualNoticeDuplicatesResponse> {
    return this.reads.duplicates(query);
  }

  @Post()
  @RateLimit('console-actions')
  @SerializeOptions({ schema: manualNoticeSavedSchema })
  create(
    @Body({ schema: manualNoticeInputSchema }) body: ManualNoticeInput,
    @Actor() actor: ConsoleActor,
  ): Promise<ManualNoticeSaved> {
    return this.notices.create(body, actor);
  }

  @Get(':id/manual')
  @SerializeOptions({ schema: manualNoticeRecordSchema })
  record(@Param('id', { schema: noticeIdSchema }) id: string): Promise<ManualNoticeRecord> {
    return this.reads.record(id);
  }

  @Put(':id')
  @RateLimit('console-actions')
  @SerializeOptions({ schema: manualNoticeSavedSchema })
  update(
    @Param('id', { schema: noticeIdSchema }) id: string,
    @Body({ schema: manualNoticeInputSchema }) body: ManualNoticeInput,
    @Actor() actor: ConsoleActor,
  ): Promise<ManualNoticeSaved> {
    return this.notices.update(id, body, actor);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RateLimit('console-actions')
  remove(
    @Param('id', { schema: noticeIdSchema }) id: string,
    @Actor() actor: ConsoleActor,
  ): Promise<void> {
    return this.notices.remove(id, actor);
  }

  @Post(':id/uploads')
  @HttpCode(HttpStatus.OK)
  @RateLimit('console-actions')
  @SerializeOptions({ schema: uploadTicketSchema })
  upload(
    @Param('id', { schema: noticeIdSchema }) id: string,
    @Body({ schema: createUploadBodySchema }) body: CreateUploadBody,
    @Actor() actor: ConsoleActor,
  ): Promise<UploadTicket> {
    return this.uploads.ticket(id, body, actor);
  }

  @Post(':id/uploads/:documentId/complete')
  @HttpCode(HttpStatus.OK)
  @RateLimit('console-actions')
  @SerializeOptions({ schema: documentStateSchema })
  completeUpload(
    @Param('id', { schema: noticeIdSchema }) id: string,
    @Param('documentId', { schema: uuidSchema }) documentId: string,
    @Actor() actor: ConsoleActor,
  ): Promise<DocumentState> {
    return this.uploads.complete(id, documentId, actor);
  }

  @Delete(':id/documents/:documentId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RateLimit('console-actions')
  removeDocument(
    @Param('id', { schema: noticeIdSchema }) id: string,
    @Param('documentId', { schema: uuidSchema }) documentId: string,
    @Actor() actor: ConsoleActor,
  ): Promise<void> {
    return this.uploads.removeDocument(id, documentId, actor);
  }
}
