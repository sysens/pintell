import type { DocumentKind } from '@pintell/contracts';
import type { ObjectStore } from '@pintell/documents/storage';
import type { DueProject } from '@pintell/sources';

import type { Clock } from '../infra/clock.js';
import type { ExtractedContent } from '../processors/harvest/document-outcome.js';
import type { LinkRegistration } from '../processors/harvest/document-links.js';
import {
  DocumentStore,
  type StoredBytes,
  type StoredDocument,
} from '../processors/harvest/document-store.js';
import { LinkStore, type ProjectLink } from '../processors/harvest/link-store.js';
import {
  CapturedDocumentStore,
  CapturedFiles,
  type CapturedIdentity,
} from '../processors/ingest/captured-files.js';
import { ListingExtras } from '../processors/ingest/listing-extras.js';
import type { ProjectDocumentInsert, ProjectUpdate } from '../processors/ingest/project-rows.js';
import { ProjectStore } from '../processors/ingest/project-store.js';
import {
  type KeyedProject,
  SourceProjectStore,
} from '../processors/ingest/source-project-store.js';
import { RecordingJobProducer, testSettings } from './fakes.js';

/** In-memory doubles of what a listing sync writes beside its notices. Excluded from the build. */

interface CapturedLink {
  readonly sourceKey: string;
  readonly kind: DocumentKind;
  readonly title: string;
}

export class MemoryCapturedDocuments extends CapturedDocumentStore {
  readonly identities: CapturedIdentity[] = [];
  readonly links: { noticeId: string; files: readonly CapturedLink[] }[] = [];

  constructor(private readonly held: ReadonlyMap<string, string | null> = new Map()) {
    super();
  }

  versions(): Promise<ReadonlyMap<string, string | null>> {
    return Promise.resolve(this.held);
  }

  saveIdentity(identity: CapturedIdentity): Promise<string> {
    this.identities.push(identity);
    return Promise.resolve(`doc-${this.identities.length}`);
  }

  link(noticeId: string, files: readonly CapturedLink[]): Promise<number> {
    this.links.push({ noticeId, files });
    return Promise.resolve(files.length);
  }
}

export class MemoryDocumentContent extends DocumentStore {
  readonly saved: { documentId: string; bytes: StoredBytes; content: ExtractedContent }[] = [];

  load(): Promise<StoredDocument | null> {
    return Promise.resolve(null);
  }

  recordFailure(): Promise<void> {
    return Promise.resolve();
  }

  saveContent(documentId: string, bytes: StoredBytes, content: ExtractedContent): Promise<void> {
    this.saved.push({ documentId, bytes, content });
    return Promise.resolve();
  }

  markRejected(): Promise<void> {
    return Promise.resolve();
  }

  openNoticesLinking(): Promise<string[]> {
    return Promise.resolve(['ADB-CSRN-120545', 'ADB-CSRN-123835']);
  }

  notify(): Promise<void> {
    return Promise.resolve();
  }

  linkedNotice(): Promise<string | null> {
    return Promise.resolve(null);
  }
}

export class MemoryPageLinks extends LinkStore {
  readonly registered: { links: readonly LinkRegistration[]; noticeId: string | null }[] = [];

  openNoticeBodies(): Promise<{ readonly id: string; readonly bodyHtml: string }[]> {
    return Promise.resolve([]);
  }

  register(links: readonly LinkRegistration[], noticeId: string | null): Promise<number> {
    this.registered.push({ links, noticeId });
    return Promise.resolve(links.length);
  }

  unregisteredProjectLinks(): Promise<ProjectLink[]> {
    return Promise.resolve([]);
  }

  storedBytes(): Promise<number> {
    return Promise.resolve(0);
  }

  dueDocuments(): Promise<{ readonly id: string; readonly url: string }[]> {
    return Promise.resolve([]);
  }
}

export class MemorySourceProjects extends SourceProjectStore {
  readonly stated: KeyedProject[] = [];
  readonly misses: { projectId: string; error: string; failed: boolean }[] = [];

  constructor(private readonly dueProjects: readonly DueProject[] = []) {
    super();
  }

  saveStated(rows: readonly KeyedProject[]): Promise<void> {
    this.stated.push(...rows);
    return Promise.resolve();
  }

  due(): Promise<DueProject[]> {
    return Promise.resolve([...this.dueProjects]);
  }

  recordMiss(
    projectId: string,
    miss: { readonly error: string; readonly failed: boolean },
  ): Promise<void> {
    this.misses.push({ projectId, error: miss.error, failed: miss.failed });
    return Promise.resolve();
  }
}

export class MemoryMirroredProjects extends ProjectStore {
  readonly saved: {
    projectId: string;
    project: ProjectUpdate;
    documents: readonly ProjectDocumentInsert[];
  }[] = [];

  errorCount(): Promise<number | null> {
    return Promise.resolve(null);
  }

  save(
    projectId: string,
    project: ProjectUpdate,
    documents: readonly ProjectDocumentInsert[],
  ): Promise<void> {
    this.saved.push({ projectId, project, documents });
    return Promise.resolve();
  }

  staffCheckDue(): Promise<string[]> {
    return Promise.resolve([]);
  }

  saveStaffLookup(): Promise<void> {
    return Promise.resolve();
  }
}

/** Object storage that accepts every file under a fixed key. */
export const acceptingObjects: Pick<ObjectStore, 'putContent'> = {
  putContent: (bytes: Uint8Array) =>
    Promise.resolve({
      key: 'content/ab/cd.pdf',
      sha256: 'a'.repeat(64),
      size: bytes.byteLength,
      created: true,
    }),
};

/** A `ListingExtras` and `CapturedFiles` over in-memory stores, with the stores to inspect. */
export function listingDoubles(
  clock: Clock,
  options: {
    readonly due?: readonly DueProject[];
    readonly held?: ReadonlyMap<string, string | null>;
  } = {},
) {
  const captured = new MemoryCapturedDocuments(options.held);
  const documents = new MemoryDocumentContent();
  const pages = new MemoryPageLinks();
  const stated = new MemorySourceProjects(options.due);
  const mirrored = new MemoryMirroredProjects();
  const jobs = new RecordingJobProducer();
  return {
    extras: new ListingExtras(
      captured,
      pages,
      documents,
      stated,
      mirrored,
      jobs,
      testSettings(),
      null,
    ),
    captured: new CapturedFiles(captured, documents, acceptingObjects, clock),
    stores: { captured, documents, pages, stated, mirrored, jobs },
  };
}
