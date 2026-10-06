import type { EvidenceDocument, EvidenceUploadTicket } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { jsonResponse, recordingFetch } from '../__fixtures__/http.js';
import { createApiClient } from '../client.js';

const DOCUMENT: EvidenceDocument = {
  id: 'ev_1',
  evidenceType: 'contract',
  label: 'Bukhara water supply contract',
  filename: 'contract.pdf',
  contentType: 'application/pdf',
  sizeBytes: 2048,
  status: 'stored',
  issuedOn: '2021-04-12',
  createdAt: '2026-10-06T10:00:00Z',
};

const TICKET: EvidenceUploadTicket = {
  documentId: 'ev_1',
  uploadUrl: 'https://storage.pintell.test/evidence/org_1/ev_1?signature=abc',
  method: 'PUT',
  headers: { 'content-type': 'application/pdf' },
  expiresAt: '2026-10-06T10:15:00Z',
};

describe('organization evidence', () => {
  it('creates an upload ticket, then completes the document', async () => {
    const { fetch, requests } = recordingFetch((request) =>
      jsonResponse(request.url.endsWith('/complete') ? DOCUMENT : TICKET),
    );
    const client = createApiClient({ baseUrl: 'https://api.pintell.test', fetch });

    const ticket = await client.organization.evidence.create({
      evidenceType: 'contract',
      filename: 'contract.pdf',
      contentType: 'application/pdf',
      sizeBytes: 2048,
      issuedOn: '2021-04-12',
    });
    const stored = await client.organization.evidence.complete(ticket.documentId);

    expect(ticket).toEqual(TICKET);
    expect(stored).toEqual(DOCUMENT);
    expect(requests.map((request) => [request.method, request.url])).toEqual([
      ['POST', 'https://api.pintell.test/v1/organization/evidence'],
      ['POST', 'https://api.pintell.test/v1/organization/evidence/ev_1/complete'],
    ]);
    expect(requests[0]?.body).toContain('"evidenceType":"contract"');
  });

  it('lists, links a download and deletes', async () => {
    const { fetch, requests } = recordingFetch((request) => {
      if (request.method === 'DELETE') {
        return new Response(null, { status: 204 });
      }
      return jsonResponse(
        request.url.endsWith('/file')
          ? { url: 'https://storage.pintell.test/ev_1', expiresAt: '2026-10-06T10:05:00Z' }
          : { items: [DOCUMENT] },
      );
    });
    const client = createApiClient({ baseUrl: 'https://api.pintell.test', fetch });

    expect((await client.organization.evidence.list()).items).toEqual([DOCUMENT]);
    expect((await client.organization.evidence.file('ev_1')).url).toBe(
      'https://storage.pintell.test/ev_1',
    );
    await expect(client.organization.evidence.remove('ev_1')).resolves.toBeUndefined();
    expect(requests.map((request) => `${request.method} ${request.url}`)).toEqual([
      'GET https://api.pintell.test/v1/organization/evidence',
      'GET https://api.pintell.test/v1/organization/evidence/ev_1/file',
      'DELETE https://api.pintell.test/v1/organization/evidence/ev_1',
    ]);
  });
});
