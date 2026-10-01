import { Test } from '@nestjs/testing';
import { sourceViewerSchema } from '@pintell/contracts';
import { SourceCandidate, type SpanLine, sourcePayload } from '@pintell/domain/compliance';
import { describe, expect, it } from 'vitest';

import type { Principal } from '../../common/auth/principal.js';
import { PermissionsService } from '../../infrastructure/authz/permissions.service.js';
import { FakePermissions } from '../catalog/testing/fixtures.js';
import { EMPTY_VIEWER, toSourceViewer } from './source-viewer.mapper.js';
import {
  SourceViewerRepository,
  type ViewerDocument,
  type ViewerRequirement,
} from './source-viewer.repository.js';
import { CONSOLE_SETTINGS } from '../console/shared/console-settings.js';
import { SourceViewerService } from './source-viewer.service.js';

const QUOTE = 'average annual turnover of at least USD 1,000,000';
const BODY = `<p>Qualification criteria.</p><p>The consultant shall have an ${QUOTE} over the last three years.</p>`;
const rows = [{ id: '11111111-1111-4111-8111-111111111111', evidenceQuote: QUOTE }];

function line(spanId: string, text: string, top: number): SpanLine {
  return {
    spanId,
    page: 1,
    order: top,
    text,
    x0: 72,
    top,
    x1: 520,
    bottom: top + 12,
    pageWidth: 595,
    pageHeight: 842,
  };
}

describe('toSourceViewer', () => {
  it('sends text ranges as absolute offsets into the canonical text', () => {
    const source = new SourceCandidate({
      kind: 'notice_body',
      documentId: null,
      isPdf: false,
      text: BODY,
      html: true,
    });
    const viewer = toSourceViewer(source, sourcePayload(source, rows, null), rows, 'Audit');
    expect(sourceViewerSchema.parse(viewer)).toEqual(viewer);
    if (viewer.mode !== 'text') {
      throw new Error('expected the text mode');
    }
    const [range] = viewer.ranges;
    expect(range?.requirementId).toBe(rows[0]?.id);
    expect(viewer.text.slice(range?.start, range?.end)).toContain('annual turnover');
    expect(viewer.blocks.length).toBe(2);
    expect(viewer.pdfUnavailableReason).toBeNull();
  });

  it('sends a PDF’s pages, lines and the lines each quote covers', () => {
    const source = new SourceCandidate({
      kind: 'document',
      documentId: '22222222-2222-4222-8222-222222222222',
      isPdf: true,
      text: `The consultant shall have an ${QUOTE}.`,
      html: false,
    });
    const spans = [
      line('p1_l1', 'The consultant shall have an average annual', 100),
      line('p1_l2', 'turnover of at least USD 1,000,000.', 114),
    ];
    const viewer = toSourceViewer(source, sourcePayload(source, rows, { spans }), rows, 'ToR.pdf');
    expect(sourceViewerSchema.parse(viewer)).toEqual(viewer);
    expect(viewer).toMatchObject({
      mode: 'pdf',
      pages: [{ page: 1, width: 595, height: 842 }],
      highlights: [{ requirementId: rows[0]?.id, spanIds: ['p1_l1', 'p1_l2'], quote: QUOTE }],
    });
  });

  it('says why a PDF is shown as text', () => {
    const source = new SourceCandidate({
      kind: 'document',
      documentId: '22222222-2222-4222-8222-222222222222',
      isPdf: true,
      text: `The consultant shall have an ${QUOTE}.`,
      html: false,
    });
    const payload = sourcePayload(source, rows, { problem: 'parser_unavailable' });
    expect(toSourceViewer(source, payload, rows, null)).toMatchObject({
      mode: 'text',
      pdfUnavailableReason: 'not_indexed',
    });
  });

  it('answers an empty text pane when there is nothing to read', () => {
    expect(toSourceViewer(null, sourcePayload(null, rows, null), rows, null)).toEqual(EMPTY_VIEWER);
  });
});

const OWN = '33333333-3333-4333-8333-333333333333';
const principal: Principal = {
  userId: 'user_1',
  sessionId: 'sess_1',
  organizationId: 'org_own',
  organizationRole: 'member',
};

function requirement(): ViewerRequirement {
  return {
    id: rows[0]?.id ?? '',
    evidenceQuote: QUOTE,
    key: 'average_annual_turnover',
    layer: 'L2',
    importance: 'high',
    isMandatory: true,
    grounding: 'verified',
    runCreatedAt: new Date('2026-09-20T00:00:00.000Z'),
    expression: { kind: 'scalar', key: 'annual_turnover_avg', op: '>=', value: 1 },
    reviewStatus: 'not_required',
    sourceKind: null,
  };
}

async function viewer(grants: readonly string[]) {
  // The repository already applies the SQL owner predicate: another
  // organization's upload is never among these rows.
  const own: ViewerDocument = {
    id: OWN,
    kind: 'tor',
    url: null,
    format: 'docx',
    hasTextLayer: null,
    title: 'Our ToR.docx',
    filename: 'Our ToR.docx',
    ownerOrganizationId: 'org_own',
  };
  const repository = {
    notice: () => Promise.resolve({ title: 'Audit', projectName: null, bodyHtml: BODY }),
    requirements: () => Promise.resolve([requirement()]),
    documents: () => Promise.resolve([own]),
    texts: (ids: readonly string[]) =>
      Promise.resolve(new Map(ids.map((id) => [id, `Our copy says: ${QUOTE}.`]))),
    spans: () => Promise.resolve([]),
  };
  const moduleRef = await Test.createTestingModule({
    providers: [
      SourceViewerService,
      { provide: SourceViewerRepository, useValue: repository },
      { provide: PermissionsService, useValue: new FakePermissions(new Set(grants)) },
      { provide: CONSOLE_SETTINGS, useValue: { rfpInTorCompliance: true } },
    ],
  }).compile();
  return moduleRef.get(SourceViewerService);
}

describe('SourceViewerService', () => {
  it('opens a readable upload of the caller’s organization on request', async () => {
    const service = await viewer([`document:${OWN}#view@user_1`]);
    const result = await service.source(principal, 'OP1', OWN);
    expect(result).toMatchObject({
      mode: 'text',
      documentId: OWN,
      pdfUnavailableReason: 'not_a_pdf',
    });
  });

  it('answers 404 for a document it may not show, including one Permify no longer grants', async () => {
    const service = await viewer([]);
    await expect(service.source(principal, 'OP1', OWN)).rejects.toMatchObject({ status: 404 });
    await expect(
      service.source(principal, 'OP1', '44444444-4444-4444-8444-444444444444'),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('falls back to the notice body when no document may be shown', async () => {
    const service = await viewer([]);
    expect(await service.source(principal, 'OP1', undefined)).toMatchObject({
      mode: 'text',
      documentId: null,
      title: 'Audit',
    });
  });
});
