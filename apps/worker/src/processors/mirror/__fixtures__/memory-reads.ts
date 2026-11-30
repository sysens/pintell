import type {
  DocumentMatch,
  DocumentRef,
  LocalAward,
  LocalDocument,
  LocalLink,
  LocalNotice,
  LocalProject,
  LocalTeamLead,
  MirrorReads,
  ResolvedDocument,
} from '../store.js';
import type { DocumentRow, MemoryData, NoticeRow } from './memory-data.js';

const EPOCH = new Date(0);

function localDocument(data: MemoryData, row: DocumentRow & { id: string }): LocalDocument {
  return {
    id: row.id,
    ifiId: row.ifiId ?? null,
    url: row.url ?? null,
    sha256: row.sha256 ?? null,
    storageKey: row.storageKey ?? null,
    status: row.status,
    kind: row.kind,
    textChars: row.textChars,
    hasText: data.texts.has(row.id),
  };
}

function localNotice(row: NoticeRow & { id: string }): LocalNotice {
  return {
    id: row.id,
    provenance: row.provenance,
    categorySource: row.categorySource ?? null,
    category: row.category ?? 'unknown',
    contentChangedAt: row.contentChangedAt ?? EPOCH,
    title: row.title ?? null,
    noticeType: row.noticeType ?? null,
    noticeStatus: row.noticeStatus ?? null,
    noticeDate: row.noticeDate ?? null,
    deadlineAt: row.deadlineAt ?? null,
    country: row.country ?? null,
    opportunityKind: row.opportunityKind ?? 'current',
  };
}

/** The Drizzle store's semantics over plain maps (the same matching order and ownership rules). */
export class MemoryMirrorReads implements MirrorReads {
  constructor(protected readonly data: MemoryData) {}

  notices(ids: readonly string[]): Promise<ReadonlyMap<string, LocalNotice>> {
    const found = new Map<string, LocalNotice>();
    for (const id of ids) {
      const row = this.data.notices.get(id);
      if (row !== undefined) {
        found.set(id, localNotice({ ...row, id }));
      }
    }
    return Promise.resolve(found);
  }

  resolveDocuments(refs: readonly DocumentRef[]): Promise<ReadonlyMap<string, ResolvedDocument>> {
    const rows = [...this.data.documents.entries()]
      .map(([id, row]) => ({ ...row, id }))
      .filter((row) => (row.ownerOrganizationId ?? null) === null);
    const resolved = new Map<string, ResolvedDocument>();
    const tests: [DocumentMatch, (ref: DocumentRef, row: (typeof rows)[number]) => boolean][] = [
      ['ifi_id', (ref, row) => row.ifiId === ref.ifiId],
      ['id', (ref, row) => row.id === ref.ifiId && (row.ifiId ?? null) === null],
      [
        'url',
        (ref, row) =>
          ref.urlHash !== null && row.urlHash === ref.urlHash && (row.ifiId ?? null) === null,
      ],
      [
        'sha256',
        (ref, row) =>
          ref.urlHash === null &&
          ref.sha256 !== null &&
          row.sha256 === ref.sha256 &&
          (row.url ?? null) === null &&
          (row.ifiId ?? null) === null,
      ],
    ];
    // As document-resolution.ts: one local row goes to one aggregator id per call.
    const claimed = new Set<string>();
    for (const [matchedBy, test] of tests) {
      for (const ref of refs) {
        const row = resolved.has(ref.ifiId)
          ? undefined
          : rows.find((candidate) => !claimed.has(candidate.id) && test(ref, candidate));
        if (row !== undefined) {
          resolved.set(ref.ifiId, { local: localDocument(this.data, row), matchedBy });
          claimed.add(row.id);
        }
      }
    }
    return Promise.resolve(resolved);
  }

  documentHoldingUrl(urlHash: string): Promise<string | null> {
    const held = [...this.data.documents.entries()].find(
      ([, row]) => row.urlHash === urlHash && (row.ownerOrganizationId ?? null) === null,
    );
    return Promise.resolve(held?.[0] ?? null);
  }

  noticeLinks(noticeId: string): Promise<readonly LocalLink[]> {
    return Promise.resolve(
      (this.data.links.get(noticeId) ?? []).map((link) => {
        const document = this.data.documents.get(link.documentId);
        return {
          ...link,
          removable:
            (document?.ownerOrganizationId ?? null) === null &&
            document?.sourceKey?.startsWith('console:') !== true,
          label: document?.url ?? document?.sha256 ?? link.documentId,
        };
      }),
    );
  }

  noticeReferences(ids: readonly string[]): Promise<ReadonlyMap<string, readonly string[]>> {
    return Promise.resolve(new Map(ids.map((id) => [id, this.data.references.get(id) ?? []])));
  }

  documentReferences(ids: readonly string[]): Promise<ReadonlyMap<string, readonly string[]>> {
    return this.noticeReferences(ids);
  }

  projects(ids: readonly string[]): Promise<ReadonlyMap<string, LocalProject>> {
    const found = new Map<string, LocalProject>();
    for (const id of ids) {
      const row = this.data.projects.get(id);
      if (row !== undefined) {
        found.set(id, {
          id,
          name: row.name ?? null,
          status: row.status ?? null,
          country: row.country ?? null,
          closingDate: row.closingDate ?? null,
          teamLeadSlugs: (this.data.projectTeamLeads.get(id) ?? []).map((lead) => lead.slug),
          documentIds: (this.data.projectDocuments.get(id) ?? []).map((document) => document.id),
        });
      }
    }
    return Promise.resolve(found);
  }

  teamLeads(slugs: readonly string[]): Promise<ReadonlyMap<string, LocalTeamLead>> {
    const found = new Map<string, LocalTeamLead>();
    for (const slug of slugs) {
      const row = this.data.teamLeads.get(slug);
      if (row !== undefined) {
        const enriched = (row.email ?? null) !== null || (row.summary ?? null) !== null;
        found.set(slug, { slug, name: row.name, title: row.title ?? null, enriched });
      }
    }
    return Promise.resolve(found);
  }

  awards(noticeIds: readonly string[]): Promise<ReadonlyMap<string, LocalAward>> {
    const found = new Map<string, LocalAward>();
    for (const noticeId of noticeIds) {
      const row = this.data.awards.get(noticeId);
      if (row !== undefined) {
        found.set(noticeId, {
          noticeId,
          awardDate: row.awardDate ?? null,
          contractPrice: row.contractPrice ?? null,
          supplierNameKey: row.supplierNameKey ?? null,
          bidders: this.data.bidders.get(noticeId)?.length ?? 0,
        });
      }
    }
    return Promise.resolve(found);
  }

  fxRates(ids: readonly string[]): Promise<ReadonlyMap<string, string>> {
    return Promise.resolve(
      new Map(
        ids.flatMap((id) => {
          const row = this.data.fxRates.get(id);
          return row === undefined ? [] : [[id, row.unitsPerUsd] as const];
        }),
      ),
    );
  }

  sanctionKeys(keys: readonly string[]): Promise<ReadonlySet<string>> {
    const stored = new Set(
      [...this.data.sanctions.values()].map((row) => `${row.source}:${row.nameKey}`),
    );
    return Promise.resolve(new Set(keys.filter((key) => stored.has(key))));
  }

  sourceLogos(): Promise<ReadonlyMap<string, string>> {
    return Promise.resolve(new Map(this.data.logos));
  }
}
