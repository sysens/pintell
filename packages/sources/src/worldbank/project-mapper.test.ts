import { readFileSync } from 'node:fs';

import { jsonObjectSchema } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import {
  type WorldBankProjectDocument,
  extractEsrsReportNo,
  mapDocument,
  mapProject,
  parseUsdAmount,
  pickEsrs,
} from './project-mapper.js';

function fixture(name: string): string {
  return readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), 'utf8');
}

const PROJECT =
  z
    .object({ projects: z.record(z.string(), jsonObjectSchema) })
    .parse(JSON.parse(fixture('project.json'))).projects.P167598 ?? {};
const DOCUMENTS = Object.entries(
  z
    .object({ documents: z.record(z.string(), jsonObjectSchema) })
    .parse(JSON.parse(fixture('documents.json'))).documents,
)
  .filter(([key]) => key !== 'facets')
  .map(([, record]) => record);

function documents(): WorldBankProjectDocument[] {
  return DOCUMENTS.map((record) => mapDocument(record, 'P167598')).filter(
    (doc): doc is WorldBankProjectDocument => doc !== null,
  );
}

function doc(overrides: Partial<WorldBankProjectDocument>): WorldBankProjectDocument {
  return {
    guid: 'g',
    projectId: 'P1',
    title: '',
    docType: '',
    docDate: null,
    language: 'English',
    pdfUrl: '',
    textUrl: '',
    pageUrl: '',
    ...overrides,
  };
}

describe('mapProject', () => {
  it('parses money and dates exactly', () => {
    const project = mapProject('P167598', PROJECT);
    expect(project).toMatchObject({
      name: 'Primary Health Care Quality Improvement Program',
      country: 'Kyrgyz Republic',
      totalAmountDisplay: '20,000,000',
      totalAmountUsd: '20000000',
      commitmentAmountUsd: '37000000',
      boardApprovalDate: '2019-06-07',
      closingDate: '2026-06-30',
      teamLead: 'Aigerim Sadykova, John Smith',
      sectors: ['Public Administration - Health', 'ICT Services'],
    });
  });

  it('refuses an amount it cannot read rather than inventing one', () => {
    expect(parseUsdAmount('$1,500.50')).toBe('1500.50');
    expect(parseUsdAmount('about 5m')).toBeNull();
    expect(parseUsdAmount(undefined)).toBeNull();
  });
});

describe('mapProject from the v3 API', () => {
  const V3 =
    z
      .object({ projects: z.record(z.string(), jsonObjectSchema) })
      .parse(JSON.parse(fixture('project-v3.json'))).projects.P505244 ?? {};

  it('reads its team leads, nested sectors and commitment, and builds the project page', () => {
    const project = mapProject('P505244', V3);
    expect(project.sectors).toEqual(expect.arrayContaining(['Forestry', 'Banking Institutions']));
    expect(project.sectorKeys).toEqual(
      expect.arrayContaining(['agriculture', 'finance', 'public_administration']),
    );
    expect(project).toMatchObject({
      teamLead: 'Albert Sole',
      commitmentAmountUsd: '255000000',
      boardApprovalDate: '2024-12-20',
      projectUrl: 'https://projects.worldbank.org/en/projects-operations/project-detail/P505244',
    });
  });
});

describe('mapDocument', () => {
  it('keeps the title, type, date and links', () => {
    const [plan] = documents();
    expect(plan).toMatchObject({
      guid: '099070826093552381',
      title: 'Kyrgyz Republic - Procurement Plan',
      docDate: '2026-07-08',
    });
    expect(plan?.pdfUrl.endsWith('.pdf')).toBe(true);
  });

  it('drops a document with no id to store it under', () => {
    expect(mapDocument({ display_title: 'x' }, 'P1')).toBeNull();
  });
});

describe('pickEsrs', () => {
  it('finds the ESRS by document type and reads its report number', () => {
    const esrs = pickEsrs(documents());
    expect(esrs).toMatchObject({ reportNo: 'ESRSA02670', date: '2023-05-16' });
    expect(esrs?.pdfUrl).toContain('esrs.pdf');
  });

  it('returns null when the project has none', () => {
    expect(pickEsrs(documents().slice(0, 1))).toBeNull();
  });

  it('falls back to the title when the type is generic', () => {
    const titled = doc({ title: 'Environmental and Social Review Summary - Additional Financing' });
    expect(pickEsrs([titled])?.title).toContain('Additional Financing');
  });

  it('prefers the Appraisal summary, newest first, undated last', () => {
    const type = 'Environmental and Social Review Summary';
    const picked = pickEsrs([
      doc({ guid: 'undated', docType: type, title: 'Appraisal ESRS draft' }),
      doc({ guid: 'old', docType: type, title: 'Appraisal ESRS', docDate: '2021-01-01' }),
      doc({ guid: 'new', docType: type, title: 'Appraisal ESRS', docDate: '2024-01-01' }),
      doc({ guid: 'concept', docType: type, title: 'Concept ESRS', docDate: '2025-01-01' }),
    ]);
    expect(picked?.guid).toBe('new');
  });

  it('extracts report numbers case-insensitively', () => {
    expect(extractEsrsReportNo('Appraisal ESRS - esrsc01234')).toBe('ESRSC01234');
    expect(extractEsrsReportNo('No number here')).toBe('');
  });
});
