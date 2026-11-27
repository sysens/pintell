import type { ExpertSearch, ExpertSearchDetail, ExpertSearchTicket } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { jsonResponse, recordingFetch } from '../__fixtures__/http.js';
import { createApiClient } from '../client.js';

const SEARCH: ExpertSearch = {
  id: 'es_1',
  title: 'RFP Supervision',
  filename: 'RFP Supervision.pdf',
  state: 'processing',
  failureCode: null,
  positionsFound: 0,
  createdAt: '2026-11-14T10:00:00Z',
};

const TICKET: ExpertSearchTicket = {
  searchId: 'es_1',
  documentId: 'doc_1',
  uploadUrl: 'https://storage.pintell.test/uploads/org_1/doc_1?signature=abc',
  method: 'PUT',
  headers: { 'content-type': 'application/pdf' },
  expiresAt: '2026-11-14T10:10:00Z',
};

const DETAIL: ExpertSearchDetail = {
  ...SEARCH,
  state: 'ready',
  positionsFound: 1,
  withheld: 0,
  positions: [
    {
      id: 'p1',
      title: 'Team Leader',
      count: 1,
      isMandatory: true,
      minimumQualifications: null,
      personMonths: 22.5,
      assessment: null,
      code: 'K-1',
      staffGroup: null,
      isKeyExpert: true,
      expertOrigin: null,
      isTeamLeader: true,
      maxPoints: 30,
      education: null,
      generalExperienceYears: 15,
      specificExperienceYears: null,
      specificExperience: null,
      similarAssignments: null,
      similarAssignmentYears: null,
      languageRequirements: null,
      evidenceQuote: 'Position K-1: Team Leader',
      seat: {
        id: 'cat_1',
        slug: 'team-leader-project-manager',
        name: { en: 'Team Leader', uz: 'Jamoa rahbari', ru: 'Руководитель группы' },
      },
      matches: [],
      candidates: 137,
      evidenceCheck: { state: 'idle', failureCode: null },
      scanCheck: null,
    },
  ],
  textSource: 'extracted',
  textIncomplete: false,
};

describe('organization expert searches', () => {
  it('opens a search, completes its upload, then reads the positions and their experts', async () => {
    const { fetch, requests } = recordingFetch((request) => {
      if (request.method === 'GET') {
        return jsonResponse(DETAIL);
      }
      return jsonResponse(request.url.endsWith('/complete') ? SEARCH : TICKET);
    });
    const client = createApiClient({ baseUrl: 'https://api.pintell.test', fetch });

    const ticket = await client.organization.expertSearches.create({
      filename: 'RFP Supervision.pdf',
      contentType: 'application/pdf',
      sizeBytes: 2048,
    });
    const queued = await client.organization.expertSearches.complete(ticket.searchId);
    const detail = await client.organization.expertSearches.get(ticket.searchId);

    expect(ticket).toEqual(TICKET);
    expect(queued).toEqual(SEARCH);
    expect(detail).toEqual(DETAIL);
    expect(requests.map((request) => [request.method, request.url])).toEqual([
      ['POST', 'https://api.pintell.test/v1/organization/expert-searches'],
      ['POST', 'https://api.pintell.test/v1/organization/expert-searches/es_1/complete'],
      ['GET', 'https://api.pintell.test/v1/organization/expert-searches/es_1'],
    ]);
    expect(requests[0]?.body).toContain('"filename":"RFP Supervision.pdf"');
  });

  it('asks for the candidates of one position to be checked', async () => {
    const answer = { status: 'queued', candidates: 7, remainingToday: 93 } as const;
    const { fetch, requests } = recordingFetch(() => jsonResponse(answer));
    const client = createApiClient({ baseUrl: 'https://api.pintell.test', fetch });
    expect(await client.organization.expertSearches.checkEvidence('es_1', 'p3')).toEqual(answer);
    expect(requests.map((request) => [request.method, request.url])).toEqual([
      [
        'POST',
        'https://api.pintell.test/v1/organization/expert-searches/es_1/positions/p3/evidence',
      ],
    ]);
  });

  it('lists the searches of the organization', async () => {
    const { fetch, requests } = recordingFetch(() => jsonResponse({ items: [SEARCH] }));
    const client = createApiClient({ baseUrl: 'https://api.pintell.test', fetch });
    expect(await client.organization.expertSearches.list()).toEqual({ items: [SEARCH] });
    expect(requests[0]?.url).toBe('https://api.pintell.test/v1/organization/expert-searches');
  });
});
