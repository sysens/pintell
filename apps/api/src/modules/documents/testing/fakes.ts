import type {
  DocumentStateRecord,
  DocumentStatesRepository,
} from '../document-states.repository.js';

export const OWN_ORG = 'org_own';
export const OTHER_ORG = 'org_other';
export const UPLOAD_ID = '0190a5f4-7b2c-7d3e-8f41-2a6b9c0d1e2f';
export const MIRRORED_ID = '0190a5f4-7b2c-7d3e-8f41-000000000001';
export const FOREIGN_ID = '0190a5f4-7b2c-7d3e-8f41-000000000002';

export function stateRecord(overrides: Partial<DocumentStateRecord> = {}): DocumentStateRecord {
  return {
    id: UPLOAD_ID,
    kind: 'tor',
    origin: 'uploaded',
    ownerOrganizationId: OWN_ORG,
    status: 'fetched',
    filename: 'ToR.pdf',
    title: 'ToR.pdf',
    url: null,
    format: 'pdf',
    contentType: 'application/pdf',
    storageKey: `uploads/${OWN_ORG}/${UPLOAD_ID}`,
    ifiId: null,
    sizeBytes: 1024,
    pageCount: 3,
    textChars: 5000,
    hasTextLayer: true,
    textSource: 'extracted',
    attempts: 1,
    lastError: null,
    createdAt: new Date('2026-09-20T00:00:00.000Z'),
    updatedAt: new Date('2026-09-20T00:01:00.000Z'),
    fetchedAt: new Date('2026-09-20T00:01:00.000Z'),
    runStatus: 'ok',
    runFinishedAt: new Date('2026-09-20T00:02:00.000Z'),
    requirementsFound: 4,
    ...overrides,
  };
}

/**
 * The document table as the SQL visibility predicate sees it: rows of other
 * organizations are never returned, exactly as `visibleDocument()` filters them.
 */
export class FakeStates implements Pick<
  DocumentStatesRepository,
  'byId' | 'forNotice' | 'requestContact'
> {
  readonly rows: DocumentStateRecord[] = [
    stateRecord(),
    stateRecord({
      id: MIRRORED_ID,
      origin: 'mirrored',
      ownerOrganizationId: null,
      filename: null,
      url: 'https://example.org/tor.pdf',
      storageKey: 'documents/ab/abc.pdf',
      runStatus: null,
      runFinishedAt: null,
      requirementsFound: null,
    }),
    stateRecord({
      id: FOREIGN_ID,
      ownerOrganizationId: OTHER_ORG,
      storageKey: `uploads/${OTHER_ORG}/${FOREIGN_ID}`,
    }),
  ];
  lookups = 0;

  private visible(organizationId: string): DocumentStateRecord[] {
    return this.rows.filter(
      (row) => row.ownerOrganizationId === null || row.ownerOrganizationId === organizationId,
    );
  }

  byId(documentId: string, organizationId: string): Promise<DocumentStateRecord | null> {
    this.lookups += 1;
    return Promise.resolve(
      this.visible(organizationId).find((row) => row.id === documentId) ?? null,
    );
  }

  forNotice(_noticeId: string, organizationId: string): Promise<DocumentStateRecord[]> {
    return Promise.resolve(this.visible(organizationId));
  }

  requestContact(): Promise<{
    name: string | null;
    organization: string | null;
    email: string | null;
    phone: string | null;
    address: string | null;
    website: string | null;
  }> {
    return Promise.resolve({
      name: 'PMU',
      organization: 'Ministry of Water',
      email: 'pmu@water.uz',
      phone: null,
      address: null,
      website: 'www.water.uz',
    });
  }
}
