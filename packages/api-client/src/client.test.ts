import type { TenderListResponse } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { jsonResponse, recordingFetch } from './__fixtures__/http.js';
import { createApiClient } from './client.js';

const page: TenderListResponse = {
  items: [
    {
      id: 'OP00312345',
      source: 'worldbank',
      funderName: null,
      provenance: 'feed',
      noticeType: 'Invitation for Bids',
      stage: 'open',
      kind: 'current',
      title: 'Rehabilitation of pumping stations',
      countries: ['Uzbekistan'],
      projectId: 'P123456',
      projectName: 'Irrigation Modernization',
      referenceNo: null,
      procurementMethodCode: 'RFB',
      procurementMethodName: 'Request for Bids',
      category: 'construction',
      subcategory: null,
      audience: null,
      sectors: ['agriculture'],
      publishedOn: '2026-09-20',
      regionLabel: null,
      plannedOpeningOn: null,
      deadline: null,
      projectAmount: null,
      budget: null,
      hasDocuments: false,
      sourceUrl: 'https://projects.worldbank.org/procurement/OP00312345',
    },
  ],
  page: 2,
  pageSize: 20,
  total: 21,
  totalIsEstimate: false,
};

describe('createApiClient', () => {
  it('lists tenders: canonical URL, headers, validated response', async () => {
    const { fetch, requests } = recordingFetch(() => jsonResponse(page));
    const client = createApiClient({
      baseUrl: 'https://api.pintell.test/',
      fetch,
      locale: () => 'ru',
      getToken: () => Promise.resolve('jwt-token'),
    });

    const result = await client.tenders.list({
      source: ['worldbank'],
      category: ['construction', 'consulting'],
      hasDocuments: false,
      page: 2,
    });

    expect(result).toEqual(page);
    expect(requests).toHaveLength(1);
    const [request] = requests;
    expect(request?.method).toBe('GET');
    expect(request?.url).toBe(
      'https://api.pintell.test/v1/tenders?category=construction&category=consulting&hasDocuments=false&page=2&source=worldbank',
    );
    expect(request?.headers.get('accept')).toBe('application/json');
    expect(request?.headers.get('accept-language')).toBe('ru');
    expect(request?.headers.get('authorization')).toBe('Bearer jwt-token');
    expect(request?.body).toBeNull();
  });

  it('sends JSON bodies and omits Authorization for anonymous callers', async () => {
    const { fetch, requests } = recordingFetch(() =>
      jsonResponse({
        results: [],
        retrieval: 'lexical',
        degradedReason: 'embeddings_unavailable',
        tookMs: 12,
      }),
    );
    const client = createApiClient({
      baseUrl: 'https://api.pintell.test',
      fetch,
      getToken: () => Promise.resolve(null),
    });

    const result = await client.search.query({ query: 'water supply' });

    expect(result.degradedReason).toBe('embeddings_unavailable');
    expect(requests[0]?.method).toBe('POST');
    expect(requests[0]?.headers.get('content-type')).toBe('application/json');
    expect(requests[0]?.headers.has('authorization')).toBe(false);
    expect(requests[0]?.body).toBe('{"query":"water supply"}');
  });

  it('resolves deletes answered with 204', async () => {
    const { fetch, requests } = recordingFetch(() => new Response(null, { status: 204 }));
    const client = createApiClient({ baseUrl: '/api', fetch, locale: 'uz' });

    await expect(client.savedSearches.remove('s_1')).resolves.toBeUndefined();
    expect(requests[0]?.url).toBe('/api/v1/saved-searches/s_1');
    expect(requests[0]?.method).toBe('DELETE');
    expect(requests[0]?.headers.get('accept-language')).toBe('uz');
  });

  it('encodes path segments', async () => {
    const { fetch, requests } = recordingFetch(() => new Response(null, { status: 204 }));
    const client = createApiClient({ baseUrl: 'https://api.pintell.test', fetch });

    await client.console.roles.removeMember('role 1', 'user_2/x');

    expect(requests[0]?.url).toBe(
      'https://api.pintell.test/v1/console/access/roles/role%201/members/user_2%2Fx',
    );
  });

  it('refuses a base URL that fetch could not resolve', () => {
    expect(() => createApiClient({ baseUrl: 'api.pintell.test' })).toThrow(TypeError);
  });
});
