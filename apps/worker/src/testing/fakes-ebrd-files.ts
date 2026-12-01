import type { DocumentKind } from '@pintell/contracts';
import type { HttpDownload } from '@pintell/sources';
import { UpstreamHttpError } from '@pintell/sources';
import type {
  EbrdDetail,
  EbrdExerciseReader,
  EceppAccessedExercise,
  EceppSection,
} from '@pintell/sources/ebrd';

import { archiveSourceKey } from '../processors/ingest/captured-archive.js';
import {
  CapturedDocumentStore,
  type CapturedIdentity,
} from '../processors/ingest/captured-files.js';
import {
  EbrdFileChecks,
  EbrdFilesStore,
  type EbrdOpenNotice,
} from '../processors/ingest/ebrd-files-store.js';
import { MemoryDocumentContent } from './fakes-listing.js';

/** In-memory doubles of what `capture-ebrd-files` reads and writes. Excluded from the build. */

interface HeldDocument {
  readonly id: string;
  readonly sourceKey: string;
  version: string | null;
}

/** The `documents` and `notice_documents` rows the capture touches, shared by its stores. */
export class MemoryCapturedRows {
  readonly documents = new Map<string, HeldDocument>();
  readonly links = new Map<string, Set<string>>();
  #issued = 0;

  /** A captured row, optionally linked to a notice; returns its id. */
  hold(sourceKey: string, version: string | null, linkedTo?: string): string {
    const held = this.documents.get(sourceKey);
    if (held !== undefined) {
      held.version = version;
      return held.id;
    }
    this.#issued += 1;
    const id = `doc-${String(this.#issued)}`;
    this.documents.set(sourceKey, { id, sourceKey, version });
    if (linkedTo !== undefined) this.linkTo(linkedTo, id);
    return id;
  }

  linkTo(noticeId: string, documentId: string): void {
    const linked = this.links.get(noticeId) ?? new Set<string>();
    linked.add(documentId);
    this.links.set(noticeId, linked);
  }

  /** The source keys linked to the notice, sorted. */
  linkedKeys(noticeId: string): string[] {
    const ids = this.links.get(noticeId) ?? new Set<string>();
    return [...this.documents.values()]
      .filter((document) => ids.has(document.id))
      .map((document) => document.sourceKey)
      .sort();
  }
}

export class MemoryCapturedLinks extends CapturedDocumentStore {
  readonly identities: CapturedIdentity[] = [];

  constructor(private readonly rows: MemoryCapturedRows) {
    super();
  }

  versions(): Promise<ReadonlyMap<string, string | null>> {
    return Promise.resolve(new Map());
  }

  saveIdentity(identity: CapturedIdentity): Promise<string> {
    this.identities.push(identity);
    return Promise.resolve(this.rows.hold(identity.sourceKey, identity.version));
  }

  link(
    noticeId: string,
    files: readonly { readonly sourceKey: string; readonly kind: DocumentKind }[],
  ): Promise<number> {
    const keys = new Set(files.map((file) => file.sourceKey));
    let linked = 0;
    for (const document of this.rows.documents.values()) {
      if (keys.has(archiveSourceKey(document.sourceKey))) {
        this.rows.linkTo(noticeId, document.id);
        linked += 1;
      }
    }
    return Promise.resolve(linked);
  }
}

export class MemoryEbrdFilesStore extends EbrdFilesStore {
  constructor(
    private readonly rows: MemoryCapturedRows,
    private readonly open: readonly EbrdOpenNotice[],
  ) {
    super();
  }

  openNotices(): Promise<EbrdOpenNotice[]> {
    return Promise.resolve([...this.open]);
  }

  heldVersions(prefix: string): Promise<ReadonlyMap<string, string | null>> {
    const versions = new Map<string, string | null>();
    for (const document of this.rows.documents.values()) {
      if (!document.sourceKey.startsWith(prefix)) continue;
      versions.set(document.sourceKey, document.version);
      versions.set(archiveSourceKey(document.sourceKey), document.version);
    }
    return Promise.resolve(versions);
  }

  linkedCaptures(noticeId: string, prefix: string): Promise<ReadonlyMap<string, string>> {
    const ids = this.rows.links.get(noticeId) ?? new Set<string>();
    return Promise.resolve(
      new Map(
        [...this.rows.documents.values()]
          .filter((document) => ids.has(document.id) && document.sourceKey.startsWith(prefix))
          .map((document) => [document.id, document.sourceKey]),
      ),
    );
  }

  unlink(noticeId: string, documentIds: readonly string[]): Promise<void> {
    for (const id of documentIds) this.rows.links.get(noticeId)?.delete(id);
    return Promise.resolve();
  }
}

export class MemoryEbrdFileChecks extends EbrdFileChecks {
  readonly checks = new Map<string, Date>();

  read(): Promise<ReadonlyMap<string, Date>> {
    return Promise.resolve(new Map(this.checks));
  }

  record(noticeId: string, at: Date): Promise<void> {
    this.checks.set(noticeId, at);
    return Promise.resolve();
  }

  forget(noticeIds: readonly string[]): Promise<void> {
    for (const id of noticeIds) this.checks.delete(id);
    return Promise.resolve();
  }
}

/** Document content whose open notices are the ones the rows link it to. */
export class LinkedDocumentContent extends MemoryDocumentContent {
  constructor(private readonly rows: MemoryCapturedRows) {
    super();
  }

  // Optional, as the base double takes no argument.
  override openNoticesLinking(documentId = ''): Promise<string[]> {
    return Promise.resolve(
      [...this.rows.links].filter(([, ids]) => ids.has(documentId)).map(([noticeId]) => noticeId),
    );
  }
}

/** An ECEPP account scripted exercise by exercise; records every read it is asked for. */
export class ScriptedExercises implements EbrdExerciseReader {
  readonly opened: string[] = [];
  readonly sectionsRead: string[] = [];
  readonly downloads: string[] = [];
  responseManagerFails = false;
  /** Exercises whose section pages answer HTTP 503. */
  readonly failing = new Set<string>();
  /** Exercises whose section pages break the reader itself (not an upstream failure). */
  readonly broken = new Set<string>();

  constructor(
    private readonly accessed: EceppAccessedExercise[],
    private readonly sections: ReadonlyMap<string, readonly EceppSection[]>,
    /** Exercises Access Opportunity would open, by ECEPP ID. */
    private readonly openable: ReadonlyMap<string, EceppAccessedExercise> = new Map(),
  ) {}

  accessedExercises(): Promise<EceppAccessedExercise[]> {
    if (this.responseManagerFails) {
      return Promise.reject(new UpstreamHttpError('ebrd', 'https://ecepp.test/manager', 503));
    }
    return Promise.resolve([...this.accessed]);
  }

  accessExercise(displayId: string, eceppId: string): Promise<EceppAccessedExercise | null> {
    this.opened.push(displayId);
    return Promise.resolve(this.openable.get(eceppId) ?? null);
  }

  exerciseSections(exerciseId: string): Promise<EceppSection[]> {
    this.sectionsRead.push(exerciseId);
    if (this.broken.has(exerciseId)) {
      return Promise.reject(new Error('section parser broke'));
    }
    if (this.failing.has(exerciseId)) {
      return Promise.reject(new UpstreamHttpError('ebrd', 'https://ecepp.test/questionnaire', 503));
    }
    return Promise.resolve([...(this.sections.get(exerciseId) ?? [])]);
  }

  downloadFile(url: string): Promise<HttpDownload> {
    this.downloads.push(url);
    return Promise.resolve({
      url,
      status: 200,
      contentType: 'text/plain',
      filename: null,
      bytes: new TextEncoder().encode('Qualification criteria. '.repeat(20)),
    });
  }
}

/** A notice page with nothing but its ECEPP ID. */
export function eceppDetail(eceppId: string): EbrdDetail {
  return {
    projectName: '',
    projectId: '',
    country: '',
    clientName: '',
    eceppId,
    exerciseName: '',
    description: '',
    typeOfProcurement: '',
    method: '',
    sector: '',
    noticeType: '',
    publicationDate: '',
    closingDate: '',
    contactName: '',
    contactEmail: '',
    respondUrl: '',
  };
}
