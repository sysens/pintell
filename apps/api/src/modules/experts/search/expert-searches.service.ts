import { randomUUID } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';
import { type Authz, uploadedDocumentTuples } from '@pintell/authz';
import type {
  CreateExpertSearchBody,
  ExpertSearch,
  ExpertSearchDetail,
  ExpertSearchList,
  ExpertSearchTicket,
  Locale,
} from '@pintell/contracts';
import type { ObjectStore } from '@pintell/documents/storage';
import { rolesForSeat, seatForPosition, seatsFilling } from '@pintell/domain/matching';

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
import { DirectoryRepository } from '../directory.repository.js';
import { localized } from '../expert-view.js';
import { ExpertsService } from '../experts.service.js';
import { matchPosition, type SeatPool, shownPositions, toSearch } from './expert-search-view.js';
import {
  ExpertSearchesRepository,
  seatCandidates,
  type SearchRecord,
} from './expert-searches.repository.js';

/** Presigned PUTs live ten minutes, as a tender's uploads do. */
const UPLOAD_URL_TTL_SECONDS = 600;
/** The searches a list shows: the organization's most recent. */
const LIST_LIMIT = 50;
/**
 * The candidates of one seat that are scored, most recently updated first. A
 * seat holds a few hundred experts; the ceiling keeps one request bounded if
 * the directory grows past that.
 */
export const CANDIDATE_POOL = 500;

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
    private readonly directory: DirectoryRepository,
    private readonly experts: ExpertsService,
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
      return { ...summary, positions: [], withheld: 0 };
    }
    const { positions, withheld } = shownPositions(record.positions);
    const seated = positions.map((position) => ({
      position,
      seat: seatForPosition(position.title),
    }));
    const pools = await this.pools(
      seated.flatMap(({ seat }) => (seat === null ? [] : [seat])),
      locale,
    );
    return {
      ...summary,
      positions: seated.map(({ position, seat }) =>
        matchPosition(position, seat === null ? undefined : pools.get(seat)),
      ),
      withheld,
    };
  }

  /** The candidates of each seat, read once however many positions share it. */
  private async pools(slugs: readonly string[], locale: Locale): Promise<Map<string, SeatPool>> {
    const wanted = [...new Set(slugs)];
    const known = new Map(
      (await this.searches.seats([...new Set(wanted.flatMap(seatsFilling))])).map((seat) => [
        seat.slug,
        seat,
      ]),
    );
    const loaded = await Promise.all(
      wanted
        .flatMap((slug) => {
          const seat = known.get(slug);
          return seat === undefined ? [] : [seat];
        })
        .map(async (seat) => {
          const filling = seatsFilling(seat.slug);
          const candidates = [
            seatCandidates(
              filling.flatMap((slug) => known.get(slug)?.id ?? []),
              filling.flatMap(rolesForSeat),
            ),
          ];
          const [bases, total] = await Promise.all([
            this.directory.page(candidates, {
              sort: 'updated',
              limit: CANDIDATE_POOL,
              offset: 0,
              locale,
            }),
            this.directory.count(candidates),
          ]);
          return { seat, bases, total };
        }),
    );
    // An expert may sit in one seat and be found for another by a role: one card each.
    const bases = new Map(loaded.flatMap((entry) => entry.bases).map((base) => [base.id, base]));
    const cards = new Map(
      (await this.experts.cards([...bases.values()])).map((card) => [card.id, card]),
    );
    return new Map(
      loaded.map(({ seat, bases: seatBases, total }) => [
        seat.slug,
        {
          seat: { id: seat.id, slug: seat.slug, name: localized(seat) },
          total,
          cards: seatBases.flatMap((base) => {
            const card = cards.get(base.id);
            return card === undefined ? [] : [card];
          }),
        },
      ]),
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
