import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Req,
  SerializeOptions,
} from '@nestjs/common';
import {
  type CreateUploadBody,
  createUploadBodySchema,
  type DocumentFile,
  documentFileSchema,
  type DocumentState,
  documentStateSchema,
  idSchema,
  noticeIdSchema,
  type SubmitDocumentUrlBody,
  submitDocumentUrlBodySchema,
  type TenderDocuments,
  tenderDocumentsSchema,
  type UploadTicket,
  uploadTicketSchema,
} from '@pintell/contracts';
import type { FastifyRequest } from 'fastify';

import { CurrentPrincipal } from '../../common/auth/auth.decorators.js';
import type { Principal } from '../../common/auth/principal.js';
import {
  RequireOrganization,
  RequireOrganizationOrConsoleModule,
} from '../../common/authz/access.decorators.js';
import { RateLimit } from '../../common/rate-limit/rate-limit.policies.js';
import { clientInfo } from '../../infrastructure/audit/audit.service.js';
import { DocumentsService } from './documents.service.js';
import { type UploadActor, UploadsService } from './uploads.service.js';

function actorOf(principal: Principal, request: FastifyRequest): UploadActor {
  return { principal, requestId: request.id, client: clientInfo(request) };
}

/** The documents tab and private uploads of one tender (members; L-21, L-57). */
@Controller('tenders')
@RequireOrganization()
export class TenderDocumentsController {
  constructor(
    private readonly documents: DocumentsService,
    private readonly uploads: UploadsService,
  ) {}

  @Get(':id/documents')
  @SerializeOptions({ schema: tenderDocumentsSchema })
  list(
    @Param('id', { schema: noticeIdSchema }) id: string,
    @CurrentPrincipal() principal: Principal,
    @Req() request: FastifyRequest,
  ): Promise<TenderDocuments> {
    return this.documents.forTender(principal, id, request.id);
  }

  @Post(':id/uploads')
  @RateLimit('uploads')
  @SerializeOptions({ schema: uploadTicketSchema })
  createUpload(
    @Param('id', { schema: noticeIdSchema }) id: string,
    @Body({ schema: createUploadBodySchema }) body: CreateUploadBody,
    @CurrentPrincipal() principal: Principal,
    @Req() request: FastifyRequest,
  ): Promise<UploadTicket> {
    return this.uploads.create(actorOf(principal, request), id, body);
  }

  @Post(':id/uploads/url')
  @RateLimit('uploads')
  @SerializeOptions({ schema: documentStateSchema })
  submitUrl(
    @Param('id', { schema: noticeIdSchema }) id: string,
    @Body({ schema: submitDocumentUrlBodySchema }) body: SubmitDocumentUrlBody,
    @CurrentPrincipal() principal: Principal,
    @Req() request: FastifyRequest,
  ): Promise<DocumentState> {
    return this.uploads.submitUrl(actorOf(principal, request), id, body);
  }

  @Post(':id/uploads/:documentId/complete')
  @HttpCode(200)
  @RateLimit('uploads')
  @SerializeOptions({ schema: documentStateSchema })
  complete(
    @Param('id', { schema: noticeIdSchema }) id: string,
    @Param('documentId', { schema: idSchema }) documentId: string,
    @CurrentPrincipal() principal: Principal,
    @Req() request: FastifyRequest,
  ): Promise<DocumentState> {
    return this.uploads.complete(actorOf(principal, request), id, documentId);
  }
}

/** One document's state and bytes; owner-only for private uploads. */
// Operators open documents from the console's documents and explorer screens;
// the service still limits them to mirrored files unless Permify says otherwise.
@Controller('documents')
@RequireOrganizationOrConsoleModule('documents', 'explorer')
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @Get(':id')
  @SerializeOptions({ schema: documentStateSchema })
  state(
    @Param('id', { schema: idSchema }) id: string,
    @CurrentPrincipal() principal: Principal,
  ): Promise<DocumentState> {
    return this.documents.state(principal, id);
  }

  @Get(':id/file')
  @SerializeOptions({ schema: documentFileSchema })
  file(
    @Param('id', { schema: idSchema }) id: string,
    @CurrentPrincipal() principal: Principal,
  ): Promise<DocumentFile> {
    return this.documents.file(principal, id);
  }
}
