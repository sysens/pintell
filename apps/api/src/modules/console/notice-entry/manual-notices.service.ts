import { Inject, Injectable } from '@nestjs/common';
import {
  isManualNoticeId,
  type ManualNoticeDocumentLink,
  type ManualNoticeInput,
  type ManualNoticeSaved,
} from '@pintell/contracts';
import type { DocumentLinkInput } from '@pintell/db';
import { normaliseUrl, urlKey } from '@pintell/documents/fetch';

import { AppError, notFound } from '../../../common/errors/app-error.js';
import { AuditService } from '../../../infrastructure/audit/audit.service.js';
import { CacheService } from '../../../infrastructure/cache/cache.service.js';
import { acceptDocumentUrl } from '../../documents/upload-rules.js';
import { NoticesService } from '../content/notices.service.js';
import { auditEntry, type ConsoleActor } from '../shared/actor.js';
import { conflict, invalidField } from '../shared/errors.js';
import { ConsoleUploadsCleaner } from './console-uploads.service.js';
import { chooseNoticeId } from './manual-notice-id.js';
import { ManualNoticeFollowUps } from './manual-notice-follow-ups.js';
import { manualNoticeWrite, writtenNotice } from './manual-notice-row.js';
import { ManualNoticesRepository, type ManualNoticeState } from './manual-notices.repository.js';

export type ManualNoticeStore = Pick<
  ManualNoticesRepository,
  | 'transaction'
  | 'state'
  | 'stateForUpdate'
  | 'insert'
  | 'update'
  | 'registerLinks'
  | 'uploadsOf'
  | 'remove'
  | 'removeDocuments'
>;
export type NoticeReader = Pick<NoticesService, 'detail'>;
export type FollowUpDispatcher = Pick<ManualNoticeFollowUps, 'dispatch'>;
export type UploadsCleaner = Pick<ConsoleUploadsCleaner, 'discard'>;

function duplicateNotice(id: string): AppError {
  return new AppError('duplicate_notice', 409, `This notice is already in Pintell (${id}).`, {
    fields: [{ path: 'bankNoticeNumber', code: 'duplicate' }],
  });
}

/** Bank notices are the bank's: the console edits and removes only what an operator entered. */
function requireManual(state: ManualNoticeState | null): ManualNoticeState {
  if (state === null) {
    throw notFound('The notice does not exist.');
  }
  if (state.provenance !== 'manual') {
    throw conflict('Only notices entered in the console can be changed here.');
  }
  return state;
}

/** The operator's links as registrations, refusing a link that carries credentials. */
function linkInputs(links: readonly ManualNoticeDocumentLink[]): DocumentLinkInput[] {
  return links.map((link, index) => {
    const url = normaliseUrl(acceptDocumentUrl(link.url));
    const urlHash = urlKey(link.url);
    if (url === null || urlHash === null) {
      throw invalidField(
        `documentLinks.${String(index)}.url`,
        'invalid_format',
        'Not a document URL.',
      );
    }
    return { url, urlHash, kind: link.kind, context: null, title: link.title };
  });
}

/** Links worth a fetch: a reference page is recorded for the reader and never read. */
function fetchable(links: readonly DocumentLinkInput[], ids: readonly string[]): string[] {
  return links.some((link) => link.kind !== 'reference_link') ? [...ids] : [];
}

/**
 * Notices operators enter by hand (the console's "add a tender"): create,
 * full replace and delete, each audited, each followed by the work a sync
 * write gets, and each retiring the public tender caches. A synced bank's
 * notice entered by its number takes that bank's id, so the sync later
 * updates the same row (bank data wins; provenance stays `manual`).
 */
@Injectable()
export class ManualNoticesService {
  constructor(
    @Inject(ManualNoticesRepository) private readonly store: ManualNoticeStore,
    @Inject(NoticesService) private readonly reader: NoticeReader,
    @Inject(ManualNoticeFollowUps) private readonly followUps: FollowUpDispatcher,
    @Inject(ConsoleUploadsCleaner) private readonly uploads: UploadsCleaner,
    @Inject(AuditService) private readonly audit: Pick<AuditService, 'record'>,
    @Inject(CacheService) private readonly cache: Pick<CacheService, 'invalidateTags'>,
  ) {}

  async create(
    input: ManualNoticeInput,
    actor: ConsoleActor,
    now: Date = new Date(),
  ): Promise<ManualNoticeSaved> {
    const choice = chooseNoticeId(input.source, input.bankNoticeNumber);
    if (!choice.ok) {
      throw invalidField('bankNoticeNumber', 'invalid_format', 'Not a notice number of this bank.');
    }
    const { id } = choice;
    if ((await this.store.state(id)) !== null) {
      throw duplicateNotice(id);
    }
    const links = linkInputs(input.documentLinks);
    const write = manualNoticeWrite(input, { now, stored: null, storedHash: null });
    const documentIds = await this.store.transaction(async (tx) => {
      const inserted = await this.store.insert(
        { id, source: input.source, createdByUserId: actor.userId, content: write.content },
        tx,
      );
      if (!inserted) {
        throw duplicateNotice(id);
      }
      const registered = await this.store.registerLinks(links, id, tx);
      await this.audit.record(
        auditEntry(actor, {
          action: 'notice.create',
          targetType: 'notice',
          targetId: id,
          metadata: { source: input.source, bankId: choice.bank, links: links.length },
        }),
        tx,
      );
      return registered.documentIds;
    });
    return this.finish(id, actor, now, {
      created: true,
      unclassified: write.unclassified,
      notice: writtenNotice(id, write.content),
      fetchDocumentIds: fetchable(links, documentIds),
    });
  }

  async update(
    id: string,
    input: ManualNoticeInput,
    actor: ConsoleActor,
    now: Date = new Date(),
  ): Promise<ManualNoticeSaved> {
    const links = linkInputs(input.documentLinks);
    const outcome = await this.store.transaction(async (tx) => {
      const state = requireManual(await this.store.stateForUpdate(id, tx));
      this.assertSameIdentity(id, state, input);
      const write = manualNoticeWrite(input, { now, stored: state, storedHash: state.contentHash });
      await this.store.update(id, input.source, write.content, tx);
      const registered = await this.store.registerLinks(links, id, tx);
      await this.audit.record(
        auditEntry(actor, {
          action: 'notice.update',
          targetType: 'notice',
          targetId: id,
          metadata: {
            source: { before: state.source, after: input.source },
            contentChanged: write.contentHash !== state.contentHash,
            links: links.length,
          },
        }),
        tx,
      );
      return { write, documentIds: registered.documentIds };
    });
    return this.finish(id, actor, now, {
      created: false,
      unclassified: outcome.write.unclassified,
      notice: writtenNotice(id, outcome.write.content),
      fetchDocumentIds: fetchable(links, outcome.documentIds),
    });
  }

  /** Idempotent: a notice already gone is a success; a bank notice is refused. */
  async remove(id: string, actor: ConsoleActor): Promise<void> {
    const removedUploads = await this.store.transaction(async (tx) => {
      const state = await this.store.stateForUpdate(id, tx);
      if (state === null) {
        return null;
      }
      requireManual(state);
      const uploads = await this.store.uploadsOf(id, tx);
      await this.store.remove(id, tx);
      await this.store.removeDocuments(uploads, tx);
      await this.audit.record(
        auditEntry(actor, {
          action: 'notice.delete',
          targetType: 'notice',
          targetId: id,
          metadata: { source: state.source, uploads: uploads.length },
        }),
        tx,
      );
      return uploads;
    });
    if (removedUploads !== null) {
      await this.uploads.discard(removedUploads);
      await this.cache.invalidateTags(['tenders']);
    }
  }

  /**
   * The id is fixed once saved: a bank notice keeps its bank and number, and
   * a `MAN-` notice cannot take a bank number later (delete and enter it again).
   */
  private assertSameIdentity(id: string, state: ManualNoticeState, input: ManualNoticeInput): void {
    if (isManualNoticeId(id)) {
      if (input.bankNoticeNumber !== null) {
        throw invalidField('bankNoticeNumber', 'immutable', 'The notice id cannot change.');
      }
      return;
    }
    if (input.source !== state.source) {
      throw invalidField('source', 'immutable', 'A bank notice keeps its bank.');
    }
    const choice =
      input.bankNoticeNumber === null ? null : chooseNoticeId(input.source, input.bankNoticeNumber);
    if (choice !== null && !(choice.ok && choice.id === id)) {
      throw invalidField('bankNoticeNumber', 'immutable', 'A bank notice keeps its number.');
    }
  }

  private async finish(
    id: string,
    actor: ConsoleActor,
    now: Date,
    write: Parameters<FollowUpDispatcher['dispatch']>[0],
  ): Promise<ManualNoticeSaved> {
    // After the commit, on every save: a retry after a Redis failure still clears the caches.
    await this.cache.invalidateTags(['tenders']);
    const followUps = await this.followUps.dispatch(write, actor.requestId, now);
    const notice = await this.reader.detail(id, now);
    return { notice, followUps: { queued: [...followUps.queued], failed: [...followUps.failed] } };
  }
}
