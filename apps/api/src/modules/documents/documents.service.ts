import { Inject, Injectable } from '@nestjs/common';
import type { DocumentFile, DocumentState, TenderDocuments } from '@pintell/contracts';
import { DEFAULT_DOWNLOAD_TTL_SECONDS, type ObjectStore } from '@pintell/documents/storage';

import type { Principal } from '../../common/auth/principal.js';
import { notFound } from '../../common/errors/app-error.js';
import { PermissionsService } from '../../infrastructure/authz/permissions.service.js';
import { InjectObjectStore } from '../../infrastructure/storage/storage.module.js';
import { NoticeCatalogRepository } from '../catalog/notice-catalog.repository.js';
import { isUuid, organizationOf, textOrNull } from '../catalog/wire.js';
import { ProjectsService } from '../projects/projects.service.js';
import { isReadable, toDocumentState, toRequestContact } from './document-state.mapper.js';
import {
  type DocumentStateRecord,
  DocumentStatesRepository,
} from './document-states.repository.js';
import { MirroredBytes } from './mirrored-bytes.js';

/** The contract caps URLs at 2048 characters; a long file name can push a signed URL past it. */
const MAX_URL_CHARS = 2048;

/**
 * Reading documents (L-21 read side, L-57 documents tab). Visibility is
 * enforced twice: the SQL predicate (mirrored, or owned by the caller's
 * organization) and, for an owned document, Permify `document#view`. Anything
 * that fails either is 404 — another organization's upload is never
 * acknowledged to exist.
 */
@Injectable()
export class DocumentsService {
  constructor(
    private readonly states: DocumentStatesRepository,
    private readonly catalog: NoticeCatalogRepository,
    private readonly projects: ProjectsService,
    @Inject(PermissionsService) private readonly permissions: Pick<PermissionsService, 'check'>,
    @InjectObjectStore() private readonly store: Pick<ObjectStore, 'presignDownload'>,
    @Inject(MirroredBytes) private readonly mirrored: Pick<MirroredBytes, 'missing'>,
  ) {}

  /** `GET /v1/tenders/:id/documents`. */
  async forTender(
    principal: Principal,
    noticeId: string,
    requestId: string,
  ): Promise<TenderDocuments> {
    const organizationId = organizationOf(principal);
    const notice = await this.catalog.findRef(noticeId);
    if (notice === null) {
      throw notFound();
    }
    const [project, records] = await Promise.all([
      this.projects.forTender(notice, requestId),
      this.states.forNotice(noticeId, organizationId),
    ]);
    const canExtract = records.some(isReadable);
    // Only while nothing readable is held: pointing vendors at a borrower's
    // inbox for a document we already have would spread the address for nothing.
    const contact = canExtract ? null : await this.states.requestContact(noticeId);
    return {
      project,
      mirrored: records.filter((row) => row.ownerOrganizationId === null).map(toDocumentState),
      uploads: records.filter((row) => row.ownerOrganizationId !== null).map(toDocumentState),
      canExtract,
      requestContact: contact === null ? null : toRequestContact(contact),
    };
  }

  /** `GET /v1/documents/:id` — clients poll this after an upload. */
  async state(principal: Principal, documentId: string): Promise<DocumentState> {
    return toDocumentState(await this.visible(principal, documentId));
  }

  /** `GET /v1/documents/:id/file` — a short-lived presigned GET, opened inline under a safe name. */
  async file(
    principal: Principal,
    documentId: string,
    now: Date = new Date(),
  ): Promise<DocumentFile> {
    const record = await this.visible(principal, documentId);
    const key = record.storageKey;
    if (key === null) {
      throw await this.mirrored.missing(record, undefined);
    }
    const filename = textOrNull(record.filename) ?? textOrNull(record.title) ?? 'document';
    const contentType = textOrNull(record.contentType, 200);
    const sign = (name: string): Promise<string> =>
      this.store.presignDownload(key, {
        filename: name,
        ...(contentType === null ? {} : { contentType }),
        expiresInSeconds: DEFAULT_DOWNLOAD_TTL_SECONDS,
      });
    let url = await sign(filename);
    if (url.length > MAX_URL_CHARS) {
      url = await sign(`document${extensionOf(filename)}`);
    }
    return {
      url,
      expiresAt: new Date(now.getTime() + DEFAULT_DOWNLOAD_TTL_SECONDS * 1000).toISOString(),
      filename,
      contentType,
    };
  }

  /**
   * A member sees mirrored documents and their organization's uploads. An
   * operator without an active organization (the route guard required the
   * documents or explorer console module) sees any row by id, but an
   * organization's upload still needs Permify `document#view` below — only its
   * members or a platform admin pass.
   */
  private async visible(principal: Principal, documentId: string): Promise<DocumentStateRecord> {
    if (!isUuid(documentId)) {
      throw notFound();
    }
    const record =
      principal.organizationId === null
        ? await this.states.byIdAnyOwner(documentId)
        : await this.states.byId(documentId, organizationOf(principal));
    if (record === null) {
      throw notFound();
    }
    if (record.ownerOrganizationId !== null) {
      const allowed = await this.permissions.check({
        entity: { type: 'document', id: record.id },
        permission: 'view',
        subject: { type: 'user', id: principal.userId },
      });
      if (!allowed) {
        throw notFound();
      }
    }
    return record;
  }
}

function extensionOf(filename: string): string {
  const match = /\.[A-Za-z0-9]{1,10}$/.exec(filename);
  return match?.[0] ?? '';
}
