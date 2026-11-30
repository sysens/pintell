import { describe, expect, it } from 'vitest';

import { assessmentTraceSchema } from './compliance/assessment.js';
import { defaultRequirementGroup } from './compliance/requirements.js';
import { sourceViewerSchema } from './documents/source.js';
import { chatStreamEventSchema } from './search/chat.js';
import { torInfoSchema } from './tenders/contacts.js';
import { tenderDetailSchema } from './tenders/detail.js';
import { tenderListItemSchema, type TenderListItem } from './tenders/list.js';

const listItem: TenderListItem = {
  id: 'OP00312345',
  source: 'worldbank',
  funderName: null,
  provenance: 'feed',
  noticeType: 'Request for Expression of Interest',
  stage: 'open',
  kind: 'current',
  title: 'Consulting services for irrigation design',
  countries: ['Uzbekistan'],
  projectId: 'P123456',
  projectName: 'Irrigation Modernization',
  referenceNo: 'UZ-IRR-CS-01',
  procurementMethodCode: 'QCBS',
  procurementMethodName: 'Quality And Cost-Based Selection',
  category: 'consulting',
  subcategory: 'engineering',
  audience: 'firm',
  sectors: ['agriculture'],
  publishedOn: '2026-09-01',
  regionLabel: null,
  plannedOpeningOn: null,
  deadline: {
    at: '2026-10-01T12:00:00Z',
    date: '2026-10-01',
    localTime: '17:00',
    timezone: 'Asia/Tashkent',
    precision: 'exact',
  },
  projectAmount: { amount: 150_000_000, currency: 'USD' },
  budget: { amount: 1_200_000, currency: 'USD', type: 'maximum' },
  hasDocuments: true,
  sourceUrl: 'https://projects.worldbank.org/en/projects-operations/procurement-detail/OP00312345',
};

const summary = {
  ...listItem,
  noticeLanguage: 'English',
  excerpt: 'The Republic of Uzbekistan has received financing…',
  updatedAt: '2026-09-02T08:00:00Z',
  lastSyncedAt: '2026-09-24T06:00:00Z',
};

describe('tender payloads', () => {
  it('accepts a list item and refuses a script URL in it', () => {
    expect(tenderListItemSchema.safeParse(listItem).success).toBe(true);
    expect(
      tenderListItemSchema.safeParse({ ...listItem, sourceUrl: 'javascript:alert(1)' }).success,
    ).toBe(false);
  });

  it('reads a list item cached before manual notices as a feed notice, and allows no source page', () => {
    const older = Object.fromEntries(
      Object.entries(listItem).filter(([key]) => key !== 'funderName' && key !== 'provenance'),
    );
    expect(tenderListItemSchema.parse(older)).toMatchObject({
      provenance: 'feed',
      funderName: null,
    });
    const manual = {
      ...listItem,
      source: 'other',
      funderName: 'UNDP',
      provenance: 'manual',
      sourceUrl: null,
    };
    expect(tenderListItemSchema.parse(manual)).toMatchObject(manual);
  });

  it('discriminates the preview from the full detail', () => {
    const preview = tenderDetailSchema.parse({
      ...summary,
      access: 'preview',
      bodyHtml: '<p>x</p>',
    });
    expect(preview.access).toBe('preview');
    expect('bodyHtml' in preview).toBe(false);
    expect(tenderDetailSchema.safeParse({ ...summary, access: 'full' }).success).toBe(false);
  });

  it('reads the TOR panel state as a tagged union', () => {
    expect(torInfoSchema.safeParse({ state: 'link', links: [], email: null }).success).toBe(false);
    expect(torInfoSchema.parse({ state: 'email', email: 'piu@example.uz' }).state).toBe('email');
  });
});

describe('compliance payloads', () => {
  it('parses a nested evaluation trace', () => {
    const trace = assessmentTraceSchema.parse({
      label: 'all',
      verdict: 'unknown',
      detail: '1 of 2 established',
      unknownReason: null,
      children: [
        {
          label: 'annual_turnover_avg >= USD 2,000,000',
          verdict: 'unknown',
          detail: 'not declared',
          unknownReason: 'missing_value',
          children: [],
        },
      ],
    });
    expect(trace.children[0]?.unknownReason).toBe('missing_value');
  });

  it('groups canonical keys and files the rest under other', () => {
    expect(defaultRequirementGroup('liquid_assets')).toBe('financial');
    expect(defaultRequirementGroup('not_debarred')).toBe('eligibility');
    expect(defaultRequirementGroup('other:site_visit')).toBe('other');
  });

  it('accepts the text mode of the source viewer with a notice-body source', () => {
    const payload = sourceViewerSchema.parse({
      mode: 'text',
      documentId: null,
      title: null,
      text: 'Minimum turnover USD 2 million.',
      blocks: [{ tag: 'p', start: 0, end: 31 }],
      ranges: [{ requirementId: 'r1', start: 0, end: 30 }],
      pdfUnavailableReason: null,
    });
    expect(payload.mode).toBe('text');
  });
});

describe('chat stream events', () => {
  it('validates each event by name', () => {
    const stage = chatStreamEventSchema.parse({
      event: 'stage',
      data: { stage: 'reading', sources: 6, reason: null },
    });
    expect(stage.event).toBe('stage');
    expect(
      chatStreamEventSchema.safeParse({
        event: 'claim',
        data: { index: 0, claim: { text: 'x', sourceIndexes: [] } },
      }).success,
    ).toBe(false);
    expect(chatStreamEventSchema.safeParse({ event: 'ping', data: {} }).success).toBe(false);
  });
});
