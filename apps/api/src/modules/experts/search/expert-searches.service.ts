import { randomUUID } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';
import { type Authz, uploadedDocumentTuples } from '@pintell/authz';
import type {
  ConfirmPositionRequirementsBody,
  CreateExpertSearchBody,
  ExpertSearch,
  ExpertSearchDetail,
  ExpertSearchList,
  ExpertSearchTicket,
  Locale,
  PositionConfirmation,
} from '@pintell/contracts';
import type { ObjectStore } from '@pintell/documents/storage';
import { seatForPosition } from '@pintell/domain/matching';

import type { Principal } from '../../../common/auth/principal.js';
import { AppError, notFound } from '../../../common/errors/app-error.js';
import { AuditService } from '../../../infrastructure/audit/audit.service.js';
import { InjectAuthz } from '../../../infrastructure/authz/authz.tokens.js';
import { PermissionsService } from '../../../infrastructure/authz/permissions.service.js';
import { JobsService } from '../../../infrastructure/queue/jobs.service.js';
import { InjectObjectStore } from '../../../infrastructure/storage/storage.module.js';
import { acceptUpload, refusalStatus } from '../../documents/upload-rules.js';
import { requireLandedUpload } from '../../documents/upload-verification.js';
import { UploadsRepository } from '../../documents/uploads.repository.js';
import type { UploadActor } from '../../documents/uploads.service.js';
import { isUuid, organizationOf } from '../../member/active-organization.js';
import { ExpertEvidenceRepository } from './expert-evidence.repository.js';
import { matchPosition, searchText, shownPositions, toSearch } from './expert-search-view.js';
import { ExpertSearchesRepository, type SearchRecord } from './expert-searches.repository.js';
import { applyConfirmation, confirmersOf, shownConfirmation } from './position-confirmations.js';
import { SeatPools } from './seat-pools.js';

/** Presigned PUTs live ten minutes, as a tender's uploads do. */
const UPLOAD_URL_TTL_SECONDS = 600;
/** The searches a list shows: the organization's most recent. */
const LIST_LIMIT = 50;
/** The name a search goes by: its file's, without the extension. */
function titleOf(filename: string): string {
  const name = filename.replace(/\.[^.]+$/u, '').trim();
  return name === '' ? filename : name;
}

/**
 * Expert searches (`/v1/organization/expert-searches`): an organization
 * uploads a tender document it holds — an REOI, a Request for Proposals,
 * Terms of Reference — the worker reads the positions it asks for, and each
 * position is answered with the directory experts who fit it.
 *
 * The upload is the private-upload flow of a tender (presigned PUT, then a
 * completion call that verifies the object and queues `process-upload`), for
 * a document that belongs to no notice. It is owned by the organization in
 * the table and in Permify, and no other organization can find it.
 */
@Injectable()
export class ExpertSearchesService {
  constructor(
    private readonly searches: ExpertSearchesRepository,
    private readonly uploads: UploadsRepository,
    private readonly pools: SeatPools,
    @Inject(ExpertEvidenceRepository)
    private readonly evidence: Pick<ExpertEvidenceRepository, 'read'>,
    @InjectObjectStore()
    private readonly store: Pick<ObjectStore, 'presignUpload' | 'verifyUpload' | 'deleteObject'>,
    @InjectAuthz() private readonly authz: Pick<Authz, 'writeRelationships'>,
    @Inject(PermissionsService) private readonly permissions: Pick<PermissionsService, 'check'>,
    @Inject(AuditService) private readonly audit: Pick<AuditService, 'record'>,
    @Inject(JobsService) private readonly jobs: Pick<JobsService, 'enqueue'>,
  ) {}

  async create(actor: UploadActor, body: CreateExpertSearchBody): Promise<ExpertSearchTicket> {
    const organizationId = organizationOf(actor.principal);
    const accepted = acceptUpload({ ...body, kind: 'tor' });
    const searchId = randomUUID();
    const documentId = randomUUID();
    // Signing is local (no request to storage), so it runs before anything is written.
    const signed = await this.store.presignUpload({
      organizationId,
      documentId,
      contentType: body.contentType,
      contentLength: body.sizeBytes,
      expiresInSeconds: UPLOAD_URL_TTL_SECONDS,
    });
    if (!signed.ok) {
      throw new AppError(signed.code, refusalStatus(signed.code));
    }
    await this.uploads.transaction(async (tx) => {
      await this.searches.create(
        {
          searchId,
          documentId,
          organizationId,
          userId: actor.principal.userId,
          title: titleOf(accepted.filename),
          filename: accepted.filename,
          contentType: body.contentType,
          sizeBytes: body.sizeBytes,
          format: accepted.format,
        },
        tx,
      );
      await this.authz.writeRelationships(uploadedDocumentTuples(documentId, organizationId));
      await this.audit.record(
        {
          action: 'expert_search.create',
          targetType: 'expert_search',
          targetId: searchId,
          actorUserId: actor.principal.userId,
          organizationId,
          metadata: { documentId, contentType: body.contentType, sizeBytes: body.sizeBytes },
          client: actor.client,
        },
        tx,
      );
    });
    return {
      searchId,
      documentId,
      uploadUrl: signed.upload.url,
      method: 'PUT',
      headers: { ...signed.upload.headers },
      expiresAt: signed.upload.expiresAt.toISOString(),
    };
  }

  /**
   * Confirms the bytes landed as declared, then queues the document for text
   * extraction and reading. Safe to repeat: a document still `pending` is
   * queued again under the same deduplication id.
   */
  async complete(actor: UploadActor, searchId: string): Promise<ExpertSearch> {
    const organizationId = organizationOf(actor.principal);
    const search = await this.owned(actor.principal, searchId);
    const { documentId } = search;
    if (search.status === 'awaiting_upload') {
      await requireLandedUpload(this.store, this.uploads, {
        organizationId,
        documentId,
        size: search.sizeBytes,
        contentType: search.contentType,
      });
      await this.uploads.transaction(async (tx) => {
        // A concurrent completion may have moved it first; only the mover audits.
        if (await this.uploads.markPending(documentId, organizationId, tx)) {
          await this.audit.record(
            {
              action: 'expert_search.upload_complete',
              targetType: 'expert_search',
              targetId: search.id,
              actorUserId: actor.principal.userId,
              organizationId,
              metadata: { documentId },
              client: actor.client,
            },
            tx,
          );
        }
      });
    }
    const current = (await this.searches.find(search.id, organizationId)) ?? search;
    if (current.status === 'pending') {
      await this.jobs.enqueue(
        'harvest',
        'process-upload',
        { documentId, organizationId, expertSearchId: search.id },
        { requestId: actor.requestId },
      );
    }
    return toSearch(current);
  }

  async list(principal: Principal): Promise<ExpertSearchList> {
    const records = await this.searches.list(organizationOf(principal), LIST_LIMIT);
    return { items: records.map(toSearch) };
  }

  async detail(
    principal: Principal,
    searchId: string,
    locale: Locale,
  ): Promise<ExpertSearchDetail> {
    const record = await this.owned(principal, searchId);
    const summary = toSearch(record);
    if (summary.state !== 'ready') {
      return { ...summary, ...searchText(record), positions: [], withheld: 0, groupWeights: null };
    }
    const shown = shownPositions(record.positions, record.textSource);
    const confirmed = shown.positions.map((position) => ({
      read: position,
      confirmed: applyConfirmation(position, record.confirmations[position.id]),
    }));
    const positions = confirmed.map(({ read, confirmed: entry }) => entry?.position ?? read);
    const seated = positions.map((position) => ({
      position,
      seat: seatForPosition(position.title),
    }));
    const [pools, checks, names] = await Promise.all([
      this.pools.load(
        seated.flatMap(({ seat }) => (seat === null ? [] : [seat])),
        locale,
      ),
      this.evidence.read(
        searchId,
        positions.map((position) => position.id),
      ),
      this.searches.userNames(confirmersOf(confirmed.map((entry) => entry.confirmed))),
    ]);
    return {
      ...summary,
      positions: seated.map(({ position, seat }, index) => ({
        ...matchPosition(position, seat === null ? undefined : pools.get(seat), {
          checks: checks.get(position.id),
          ...(record.groupWeights === null ? {} : { weights: record.groupWeights }),
        }),
        confirmation: shownConfirmation(confirmed[index]?.confirmed ?? null, names),
      })),
      withheld: shown.withheld,
      groupWeights: record.groupWeights,
      ...searchText(record),
    };
  }

  /**
   * Keeps what a member confirmed a position asks, corrected or as read. The
   * search then matches and checks evidence against it.
   */
  async confirm(
    actor: UploadActor,
    searchId: string,
    positionId: string,
    body: ConfirmPositionRequirementsBody,
    now: Date = new Date(),
  ): Promise<PositionConfirmation> {
    const organizationId = organizationOf(actor.principal);
    const record = await this.owned(actor.principal, searchId);
    const position =
      toSearch(record).state === 'ready'
        ? shownPositions(record.positions, record.textSource).positions.find(
            (entry) => entry.id === positionId,
          )
        : undefined;
    if (position === undefined) {
      throw notFound('Expert search position not found.');
    }
    const stored = {
      title: position.title,
      requirements: body,
      confirmedBy: actor.principal.userId,
      confirmedAt: now.toISOString(),
    };
    const applied = applyConfirmation(position, stored);
    await this.searches.confirm(record.id, organizationId, positionId, stored);
    await this.audit.record({
      action: 'expert_search.confirm_requirements',
      targetType: 'expert_search',
      targetId: record.id,
      actorUserId: actor.principal.userId,
      organizationId,
      metadata: { positionId, edited: applied?.confirmation.edited ?? false },
      client: actor.client,
    });
    const names = await this.searches.userNames([actor.principal.userId]);
    return (
      shownConfirmation(applied, names) ?? {
        confirmedAt: stored.confirmedAt,
        confirmedBy: null,
        edited: false,
        asRead: body,
      }
    );
  }

  /** The caller's organization's search, or 404 — another organization's does not exist. */
  private async owned(principal: Principal, searchId: string): Promise<SearchRecord> {
    const record = isUuid(searchId)
      ? await this.searches.find(searchId, organizationOf(principal))
      : null;
    const mayView =
      record !== null &&
      (await this.permissions.check({
        entity: { type: 'document', id: record.documentId },
        permission: 'view',
        subject: { type: 'user', id: principal.userId },
      }));
    if (record === null || !mayView) {
      throw notFound();
    }
    return record;
  }
}
