import type { ConsoleUser } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { jsonResponse, recordingFetch } from '../../__fixtures__/http.js';
import { createApiClient } from '../../client.js';

const BASE = 'https://api.pintell.test';

const user: ConsoleUser = {
  id: 'user_2',
  email: null,
  fullName: 'Aziz',
  imageUrl: null,
  isSuperAdmin: true,
  roles: [],
  modules: [],
  lastSignInAt: null,
  deactivatedAt: null,
  createdAt: '2026-09-01T00:00:00.000Z',
};

describe('console access and review calls', () => {
  it('grants and revokes super-admin on the person', async () => {
    const { fetch, requests } = recordingFetch(() => jsonResponse(user));
    const client = createApiClient({ baseUrl: BASE, fetch });
    await client.console.users.grantSuperAdmin('user_2');
    await client.console.users.revokeSuperAdmin('user_2');
    await client.console.users.deactivate('user_2');
    expect(requests.map((request) => `${request.method} ${request.url}`)).toEqual([
      `POST ${BASE}/v1/console/access/users/user_2/super-admin`,
      `DELETE ${BASE}/v1/console/access/users/user_2/super-admin`,
      `POST ${BASE}/v1/console/access/users/user_2/deactivate`,
    ]);
  });

  it('sends one bulk decision for the selected organizations', async () => {
    const { fetch, requests } = recordingFetch(() =>
      jsonResponse({ results: [{ id: 'org_a', outcome: 'updated' }] }),
    );
    const client = createApiClient({ baseUrl: BASE, fetch });
    const response = await client.console.organizations.reviewMany({
      ids: ['org_a'],
      status: 'confirmed',
    });
    expect(response.results[0]?.outcome).toBe('updated');
    expect(requests[0]?.url).toBe(`${BASE}/v1/console/organizations/review`);
    expect(JSON.parse(requests[0]?.body ?? '{}')).toEqual({ ids: ['org_a'], status: 'confirmed' });
  });

  it('reads the notice runs and the vendor profile under their resources', async () => {
    const { fetch, requests } = recordingFetch((request) =>
      jsonResponse(
        request.url.endsWith('/runs')
          ? { items: [], truncated: false }
          : {
              organizationId: 'org_a',
              kind: null,
              country: null,
              sectors: [],
              countries: [],
              capability: { scalars: {}, collections: {} },
              consentedAt: null,
              createdAt: null,
              updatedAt: null,
              updatedBy: null,
            },
      ),
    );
    const client = createApiClient({ baseUrl: BASE, fetch });
    const runs = await client.console.explorer.noticeRuns('OP00312345');
    const profile = await client.console.organizations.profile('org_a');
    expect(runs.truncated).toBe(false);
    expect(profile.updatedAt).toBeNull();
    expect(requests.map((request) => `${request.method} ${request.url}`)).toEqual([
      `GET ${BASE}/v1/console/explorer/notices/OP00312345/runs`,
      `GET ${BASE}/v1/console/organizations/org_a/profile`,
    ]);
  });

  it('reviews a scope summary under the notice id', async () => {
    const { fetch, requests } = recordingFetch(() =>
      jsonResponse({
        noticeId: 'OP00312345',
        noticeTitle: 'Supervision',
        noticeCountry: null,
        noticeDeadlineDate: null,
        scopeSummary: { en: 'Scope', uz: null, ru: null },
        extractionConfidence: 0.5,
        reviewStatus: 'approved',
        reviewedAt: null,
        reviewedBy: null,
        reviewNote: null,
        runId: null,
        evaluationCriteria: 0,
        requiredDocuments: 0,
        updatedAt: '2026-09-01T00:00:00.000Z',
        criteria: [],
        documents: [],
      }),
    );
    const client = createApiClient({ baseUrl: BASE, fetch });
    await client.console.summaries.review('OP00312345', { decision: 'approved' });
    expect(requests[0]?.url).toBe(`${BASE}/v1/console/summaries/OP00312345/review`);
    expect(requests[0]?.method).toBe('POST');
  });
});
