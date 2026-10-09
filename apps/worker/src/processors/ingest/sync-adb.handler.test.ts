import { parseHtml, type SourceProject } from '@pintell/sources';
import type { CsrnDetail, CsrnRecord, CsrnRow, ListingPageResult } from '@pintell/sources/adb';
import { describe, expect, it } from 'vitest';

import {
  FixedClock,
  MemoryLeaseStore,
  RecordingCacheTags,
  testContext,
  testSettings,
} from '../../testing/fakes.js';
import {
  fakeUpstreams,
  MemoryNoticeStore,
  MemorySyncRunStore,
  recordingFollowUps,
} from '../../testing/fakes-ingest.js';
import { listingDoubles } from '../../testing/fakes-listing.js';
import { NoticeWriter } from './notice-writer.js';
import { SyncListingHandlers } from './sync-listing.handler.js';

const NOW = new Date('2026-09-24T08:00:00.000Z');

const ROW: CsrnRow = {
  csrnId: '119470',
  title: 'TA-6822 REG: Urban Logistics - Consulting Firm',
  projectUrl: 'https://www.adb.org/projects/55154-002/main',
  projectId: '55154-002',
  expertise: 'Transport planning',
  consultantType: 'Firm',
  engagementMonths: '10',
  published: '07-Sep-2026',
  deadline: '09-Oct-2026 04:00 PM',
  tokens: { csrnId: 't', rowIndex: '0', rowId: 'CsrnHomeAM.CsrnResultVO1119470abcdefgh' },
};

const PROFILE: CsrnDetail = {
  consultantType: 'Firm',
  selectionMethod: "Simplified Consultants' Qualifications Selection (SCQS)",
  consultantSource: 'International',
  proposalType: 'Single-Stage Proposal (SSP)',
  selectionTitle: 'Urban Logistics',
  packageNo: '',
  packageName: 'Urban logistics study',
  totalInputs: '',
  engagementDuration: '10',
  engagementUnit: 'MONTH',
  budgetCurrency: 'USD',
  budgetAmount: '160,600',
  budgetType: 'maximum',
  approvalNo: '6822',
  approvalDate: '01-Jul-2026',
  commencementDate: '',
  contractType: 'Lump sum',
  openToNonMemberCountries: false,
  officerName: 'A. Officer',
  officerDesignation: 'Principal Economist',
  officerOrganization: 'Asian Development Bank',
  officerEmail: 'officer@example.org',
  inquiriesName: '',
  inquiriesDesignation: '',
  inquiriesOrganization: '',
  inquiriesEmail: '',
  statusNote: '',
  countryOfAssignment: ['India'],
  countryOfEligibility: [],
  contractExtensionNote: [],
  agencies: [{ name: 'Ministry of Commerce', country: 'India', role: 'Executing Agency' }],
  history: [],
  profileText: 'Consultant Type Firm',
};

const RECORD: CsrnRecord = {
  profile: PROFILE,
  tor: null,
  cost: null,
  dataSheet: null,
  evaluation: null,
  attachments: [
    {
      table: 'TorAttachmentRN',
      title: 'Detailed Terms of Reference',
      description: '',
      category: 'CSRN Terms of Reference',
      dataType: 'File',
      url: '',
      lastUpdated: '08-Sep-2026',
    },
    {
      table: 'attachmentBeanRfp',
      title: 'ADB Procurement Policy',
      description: 'ADB Procurement Policy',
      category: 'Reference',
      dataType: 'Web Page',
      url: 'https://www.adb.org/documents/adb-procurement-policy',
      lastUpdated: '08-Apr-2026',
    },
  ],
};

const IATI_PROJECT: SourceProject = {
  id: '55154-002',
  source: 'adb',
  name: 'Urban Logistics Program',
  description: 'Improves urban freight.',
  country: 'India',
  status: 'Active',
  implementingAgency: 'Ministry of Commerce',
  officerName: 'A. Officer',
  officerEmail: 'officer@example.org',
  sectorLabels: [],
  sectors: ['transport'],
  approvalDate: '2025-12-01',
  closingDate: '2029-06-30',
  commitmentUsd: 2_000_000,
  projectUrl: 'https://www.adb.org/projects/55154-002/main',
  documents: [],
};

function setup(features: Parameters<typeof testSettings>[0] = {}) {
  const store = new MemoryNoticeStore();
  const clock = new FixedClock(NOW);
  const doubles = listingDoubles(clock, { due: [{ id: '55154-002', country: 'India' }] });
  const state = { url: 'https://selfservice.adb.org/', document: parseHtml('') };
  const upstreams = fakeUpstreams({
    adb: {
      async *iterateListingPages(): AsyncGenerator<ListingPageResult> {
        yield await Promise.resolve({
          ok: true as const,
          page: { pageNumber: 1, rows: [ROW], dropped: 0, hasNext: false, state },
        });
      },
      async readCsrn(_page, row, options) {
        const [file] = RECORD.attachments;
        if (options.files !== null && file !== undefined) {
          await options.files.save({
            noticeId: options.noticeId,
            attachment: {
              title: file.title,
              description: file.description,
              url: null,
              kind: 'tor',
              sourceKey: `adb:csrn:${row.csrnId}:${file.title}`,
              version: file.lastUpdated,
            },
            bytes: new TextEncoder().encode('Terms of Reference. '.repeat(20)),
            contentType: 'text/plain',
            filename: 'tor.txt',
          });
        }
        return { record: RECORD, files: { captured: 1, unchanged: 0, failures: [] } };
      },
      assignments: (facet) =>
        Promise.resolve(
          new Map([
            [
              '119470',
              facet.box === 'Sector'
                ? ['Transport, and information and communication technology']
                : ['India'],
            ],
          ]),
        ),
    },
    adbProjects: {
      async *mirror() {
        yield await Promise.resolve({ ok: true as const, id: '55154-002', project: IATI_PROJECT });
      },
    },
  });
  const handler = new SyncListingHandlers(
    upstreams,
    store,
    new NoticeWriter(store, clock),
    new MemorySyncRunStore(),
    recordingFollowUps().dispatcher,
    doubles.extras,
    doubles.captured,
    new RecordingCacheTags(),
    clock,
    testSettings(features),
    new MemoryLeaseStore(),
  );
  return { handler, store, stores: doubles.stores };
}

describe('SyncListingHandlers.adb', () => {
  it('writes the opportunity model, captures and links files, and mirrors the project', async () => {
    const { handler, store, stores } = setup();
    const result = await handler.adb(
      { trigger: 'schedule', refreshProfiles: false },
      testContext({ name: 'sync-adb' }),
    );

    const [row] = store.batches[0]?.inserts ?? [];
    expect(row).toMatchObject({
      id: 'ADB-CSRN-119470',
      opportunityKind: 'current',
      sectors: ['transport', 'ict'],
      budgetType: 'maximum',
      estimatedValue: '160600.00',
    });
    expect(row?.opportunity?.applyChannel).toMatchObject({ kind: 'portal', deepLink: false });
    expect(stores.captured.identities).toHaveLength(1);
    expect(stores.captured.identities[0]).toMatchObject({
      sourceKey: 'adb:csrn:119470:Detailed Terms of Reference',
      kind: 'tor',
    });
    expect(stores.documents.saved[0]?.content.status).toBe('fetched');
    expect(stores.captured.links[0]).toMatchObject({ noticeId: 'ADB-CSRN-119470' });
    expect(stores.pages.registered[0]?.links[0]).toMatchObject({ kind: 'reference_link' });
    expect(stores.stated.stated[0]).toMatchObject({ id: '55154-002', set: { source: 'adb' } });
    expect(stores.mirrored.saved[0]).toMatchObject({
      projectId: '55154-002',
      project: {
        name: 'Urban Logistics Program',
        sectorKeys: ['transport'],
        commitmentAmountUsd: '2000000.00',
      },
    });
    expect(result).toMatchObject({ filesCaptured: 1, projectsMirrored: 1 });
  });

  it('captures nothing while harvesting is off', async () => {
    const { handler, stores } = setup({ harvest: false });
    await handler.adb(
      { trigger: 'schedule', refreshProfiles: false },
      testContext({ name: 'sync-adb' }),
    );

    expect(stores.captured.identities).toEqual([]);
  });
});
