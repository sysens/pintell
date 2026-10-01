import type { SourceProject, SourceProjectDocument } from '@pintell/sources';
import { describe, expect, it } from 'vitest';

import {
  mirroredProjectRow,
  sourceProjectDocumentRows,
  statedProjectRow,
} from './source-project-rows.js';

const NOW = new Date('2026-09-25T08:00:00.000Z');
const PDF_URL = 'https://www.adb.org/sites/default/files/project-documents/53261/lna.pdf';
const LOAN_AGREEMENT: SourceProjectDocument = {
  id: 'adb-0123',
  title: 'Loan Agreement',
  type: '',
  date: '2023-01-15',
  language: 'en',
  url: PDF_URL,
  isFile: true,
};

const PROJECT: SourceProject = {
  id: '53261-001',
  source: 'adb',
  name: 'Sustainable Coastal and Marine Fisheries Project',
  description: 'Invests in coastal fisheries.',
  country: 'Cambodia',
  status: 'Active',
  implementingAgency: 'Ministry of Agriculture, Forestry & Fisheries',
  officerName: 'Alvin Lopez',
  officerEmail: 'officer@example.org',
  sectorLabels: [],
  sectors: ['agriculture', 'water_urban'],
  approvalDate: '2022-12-22',
  closingDate: '2030-02-28',
  commitmentUsd: 63_000_000,
  projectUrl: 'https://www.adb.org/projects/53261-001/main',
  documents: [LOAN_AGREEMENT],
};

describe('source project rows', () => {
  it('leaves out a list the registry left empty, so the notices’ sector labels survive', () => {
    const row = mirroredProjectRow(PROJECT, NOW);
    expect(row).not.toHaveProperty('sectors');
    expect(row).toMatchObject({
      source: 'adb',
      sectorKeys: ['agriculture', 'water_urban'],
      teamLeadRaw: 'Alvin Lopez',
      contactEmail: 'officer@example.org',
      commitmentAmountUsd: '63000000.00',
      documentsCount: 1,
      documentsFetchedAt: NOW,
      errorCount: 0,
      nextRetryAt: null,
    });
  });

  it('marks a notice-stated project as not read from a registry yet', () => {
    const row = statedProjectRow({ ...PROJECT, documents: null, sectorLabels: ['Energy'] }, NOW);
    expect(row).toMatchObject({ fetchedAt: NOW, sectors: ['Energy'] });
    expect(row).not.toHaveProperty('documentsFetchedAt');
  });

  it('files a PDF link as the file and anything else as a page', () => {
    const page: SourceProjectDocument = { ...LOAN_AGREEMENT, id: 'adb-9', isFile: false };
    const project = { ...PROJECT, documents: [LOAN_AGREEMENT, page] };
    expect(sourceProjectDocumentRows(project, NOW).map((row) => [row.pdfUrl, row.url])).toEqual([
      [PDF_URL, null],
      [null, PDF_URL],
    ]);
  });
});
