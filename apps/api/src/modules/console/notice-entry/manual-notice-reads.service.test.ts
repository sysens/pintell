import { describe, expect, it } from 'vitest';

import { AppError } from '../../../common/errors/app-error.js';
import { NOW } from '../testing/console-fakes.js';
import { noticeRow } from '../testing/content-fixtures.js';
import type { RecordRow } from './manual-notice-record.js';
import { duplicateProbe, ManualNoticeReadsService } from './manual-notice-reads.service.js';
import type { LinkedDocumentRow } from './manual-notices.repository.js';
import type { DuplicateProbe, DuplicateRow } from './notice-duplicates.repository.js';

function recordRow(overrides: Partial<RecordRow> = {}): RecordRow {
  return {
    id: 'ADB-CSRN-120545',
    source: 'adb',
    funderName: null,
    provenance: 'manual',
    title: 'Road supervision',
    country: null,
    countries: ['Uzbekistan', 'Tajikistan'],
    noticeType: 'Request for Expression of Interest',
    noticeStatus: null,
    noticeLanguage: null,
    opportunityKind: 'current',
    category: 'consulting',
    categorySource: 'rules',
    subcategory: 'engineering',
    consultingAudience: 'firm',
    procurementGroup: null,
    procurementMethodCode: 'QCBS',
    procurementMethodName: null,
    sectors: ['transport'],
    sectorLabels: [],
    noticeDate: '2026-09-20',
    submissionDate: null,
    deadlineDate: '2026-10-15',
    deadlineTimeRaw: '11:59 PM',
    deadlineTimeZone: 'Asia/Manila',
    estimatedValue: '250000.00',
    currency: 'USD',
    budgetType: 'maximum',
    projectId: 'P123456',
    projectName: null,
    bidReference: null,
    contactName: null,
    contactOrganization: null,
    contactAddress: null,
    contactCity: null,
    contactCountry: null,
    contactPhone: null,
    contactEmail: null,
    // The bank's value, not an address the form can take.
    contactWebUrl: 'javascript:void(0)',
    bodyHtml: '<p>Scope</p>',
    opportunity: null,
    createdByUserId: 'user_operator',
    createdByName: 'Aziz',
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

const upload: LinkedDocumentRow = {
  id: 'd0000000-0000-4000-8000-000000000001',
  kind: 'tor',
  origin: 'captured',
  status: 'fetched',
  title: 'tor.pdf',
  filename: 'tor.pdf',
  url: null,
  sourceKey: 'console:d0000000-0000-4000-8000-000000000001',
};

function setup(row: RecordRow | null, matches: DuplicateRow[] = []) {
  const probes: DuplicateProbe[] = [];
  const service = new ManualNoticeReadsService(
    {
      record: () => Promise.resolve(row),
      linkedDocuments: () => Promise.resolve([upload]),
    },
    {
      find: (probe: DuplicateProbe) => {
        probes.push(probe);
        return Promise.resolve(matches);
      },
    },
  );
  return { service, probes };
}

describe('duplicateProbe', () => {
  it('looks for the id a bank number yields, the number as a reference, and the title', () => {
    expect(duplicateProbe({ q: 'Road supervision', source: 'adb', number: '120545' })).toEqual({
      candidateId: 'ADB-CSRN-120545',
      probe: {
        ids: ['ADB-CSRN-120545', '120545'],
        reference: '120545',
        title: 'Road supervision',
        excludeId: null,
      },
    });
  });

  it('ignores a title too short to warn about, and gives no candidate for an unsynced funder', () => {
    expect(
      duplicateProbe({ q: 'Road', source: 'other', number: 'OP00459233', excludeId: 'MAN-1' }),
    ).toEqual({
      candidateId: null,
      probe: { ids: ['OP00459233'], reference: 'OP00459233', title: null, excludeId: 'MAN-1' },
    });
  });
});

describe('ManualNoticeReadsService', () => {
  it('answers the matches as console notices with what they matched on', async () => {
    const { service } = setup(null, [
      { notice: noticeRow({ id: 'ADB-CSRN-120545', source: 'adb' }), matchedOn: ['id', 'title'] },
    ]);
    const answer = await service.duplicates(
      { q: 'Road supervision', source: 'adb', number: '120545' },
      NOW,
    );
    expect(answer.candidateId).toBe('ADB-CSRN-120545');
    expect(answer.matches).toHaveLength(1);
    expect(answer.matches[0]).toMatchObject({
      notice: { id: 'ADB-CSRN-120545', provenance: 'feed' },
      matchedOn: ['id', 'title'],
    });
  });

  it('reads a manual notice back as the form’s fields, leaving out what the form cannot take', async () => {
    const { service } = setup(recordRow());
    const record = await service.record('ADB-CSRN-120545');
    expect(record).toMatchObject({
      id: 'ADB-CSRN-120545',
      bankNoticeNumber: '120545',
      categorySource: 'rules',
      createdBy: { id: 'user_operator', name: 'Aziz' },
      documents: [{ id: upload.id, uploadedHere: true, url: null }],
    });
    expect(record.fields).toMatchObject({
      country: 'Uzbekistan',
      countries: ['Tajikistan'],
      deadlineTime: '23:59',
      deadlineTimeZone: 'Asia/Manila',
      estimatedValue: 250000,
      currency: 'USD',
      contactWebUrl: null,
      subcategory: 'engineering',
    });
  });

  it('refuses to open a bank notice in the edit form', async () => {
    const { service } = setup(recordRow({ provenance: 'feed' }));
    const caught = await service.record('ADB-CSRN-120545').then(
      () => null,
      (error: Error) => error,
    );
    expect(caught).toBeInstanceOf(AppError);
    expect(caught).toMatchObject({ code: 'conflict' });
  });
});
