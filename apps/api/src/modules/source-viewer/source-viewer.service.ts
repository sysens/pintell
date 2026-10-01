import { Inject, Injectable } from '@nestjs/common';
import type { SourceViewerPayload } from '@pintell/contracts';
import {
  chooseSource,
  type EvidenceRow,
  MAX_SOURCE_CANDIDATES,
  needsPageIndex,
  orderDocuments,
  type PageIndex,
  selectRequirements,
  SourceCandidate,
  sourceInputs,
  sourcePayload,
} from '@pintell/domain/compliance';

import type { Principal } from '../../common/auth/principal.js';
import { notFound } from '../../common/errors/app-error.js';
import { PermissionsService } from '../../infrastructure/authz/permissions.service.js';
import { isUuid, organizationOf, textOrNull } from '../catalog/wire.js';
import { type ConsoleSettings, InjectConsoleSettings } from '../console/shared/console-settings.js';
import { toSourceViewer } from './source-viewer.mapper.js';
import { SourceViewerRepository, type ViewerDocument } from './source-viewer.repository.js';

const isPdf = (document: ViewerDocument): boolean => document.format === 'pdf';

/**
 * `GET /v1/tenders/:id/source` (L-29). Without `documentId` the source is
 * chosen by the evidence — whichever candidate contains the most of the
 * quotes this organization is shown (the notice body, or up to four readable
 * documents, private uploads of this organization included). Highlights are
 * located by exact match on every request, never stored and never guessed.
 */
@Injectable()
export class SourceViewerService {
  constructor(
    private readonly viewer: SourceViewerRepository,
    @Inject(PermissionsService) private readonly permissions: Pick<PermissionsService, 'check'>,
    @InjectConsoleSettings()
    private readonly settings: Pick<ConsoleSettings, 'rfpInTorCompliance'>,
  ) {}

  async source(
    principal: Principal,
    noticeId: string,
    documentId: string | undefined,
  ): Promise<SourceViewerPayload> {
    const organizationId = organizationOf(principal);
    const notice = await this.viewer.notice(noticeId);
    if (notice === null) {
      throw notFound();
    }
    const [stored, listed] = await Promise.all([
      this.viewer.requirements(noticeId, organizationId),
      this.viewer.documents(noticeId, organizationId),
    ]);
    // The rows the requirement list shows, by the same selection, so every
    // highlight belongs to a criterion the vendor can see.
    const rules = { rfpInTor: this.settings.rfpInTorCompliance };
    const rows: EvidenceRow[] = [...selectRequirements(stored, rules).rows];
    const documents = await this.permitted(principal, listed);

    let source: SourceCandidate | null;
    if (documentId === undefined) {
      source = await this.bestSource(notice.bodyHtml, documents, rows);
    } else {
      const document = isUuid(documentId)
        ? documents.find((candidate) => candidate.id === documentId)
        : undefined;
      if (document === undefined) {
        throw notFound();
      }
      const texts = await this.viewer.texts([document.id]);
      const candidate = new SourceCandidate({
        kind: 'document',
        documentId: document.id,
        isPdf: isPdf(document),
        text: texts.get(document.id) ?? '',
        html: false,
      });
      source = candidate.blocks.length === 0 && !candidate.input.isPdf ? null : candidate;
    }

    const index = needsPageIndex(source) ? await this.pageIndex(source, documents) : null;
    const payload = sourcePayload(source, rows, index);
    const chosen = documents.find((document) => document.id === payload.documentId);
    const title =
      chosen === undefined
        ? (textOrNull(notice.title) ?? textOrNull(notice.projectName))
        : (textOrNull(chosen.title) ?? textOrNull(chosen.filename));
    return toSourceViewer(source, payload, rows, title);
  }

  /** Owned documents pass Permify `document#view` as well as the SQL owner predicate. */
  private async permitted(
    principal: Principal,
    documents: readonly ViewerDocument[],
  ): Promise<ViewerDocument[]> {
    const checks = await Promise.all(
      documents.map((document) =>
        document.ownerOrganizationId === null
          ? Promise.resolve(true)
          : this.permissions.check({
              entity: { type: 'document', id: document.id },
              permission: 'view',
              subject: { type: 'user', id: principal.userId },
            }),
      ),
    );
    return documents.filter((_document, index) => checks[index] === true);
  }

  private async bestSource(
    bodyHtml: string | null,
    documents: readonly ViewerDocument[],
    rows: readonly EvidenceRow[],
  ): Promise<SourceCandidate | null> {
    // The same relevance order extraction reads documents in; only the texts
    // of the candidates actually considered are loaded.
    const candidates = orderDocuments(
      documents.map((document) => ({ ...document, url: document.url ?? '' })),
    ).slice(0, MAX_SOURCE_CANDIDATES);
    const texts = await this.viewer.texts(candidates.map((document) => document.id));
    const inputs = sourceInputs(
      bodyHtml,
      candidates.map((document) => ({
        id: document.id,
        kind: document.kind,
        url: document.url,
        isPdf: isPdf(document),
        text: texts.get(document.id) ?? '',
      })),
    );
    return chooseSource(
      inputs,
      rows.map((row) => row.evidenceQuote),
    );
  }

  private async pageIndex(
    source: SourceCandidate | null,
    documents: readonly ViewerDocument[],
  ): Promise<PageIndex> {
    const documentId = source?.input.documentId ?? null;
    if (documentId === null) {
      return { problem: 'file_missing' };
    }
    const spans = await this.viewer.spans(documentId);
    if (spans.length > 0) {
      return { spans };
    }
    const document = documents.find((candidate) => candidate.id === documentId);
    // A known scan has no lines to index; anything else was simply not indexed.
    return { problem: document?.hasTextLayer === false ? 'no_text_layer' : 'parser_unavailable' };
  }
}
