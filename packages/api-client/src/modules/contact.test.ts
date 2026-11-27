import { describe, expect, it } from 'vitest';

import { recordingFetch } from '../__fixtures__/http.js';
import { createApiClient } from '../client.js';

describe('contact form', () => {
  it('posts the message without a session and resolves on 204', async () => {
    const { fetch, requests } = recordingFetch(() => new Response(null, { status: 204 }));
    const client = createApiClient({ baseUrl: 'https://api.pintell.test', fetch });

    await expect(
      client.contact.send({
        name: 'Jane Doe',
        email: 'jane@pearl.test',
        message: 'Hello',
        locale: 'en',
        website: '',
      }),
    ).resolves.toBeUndefined();

    expect(requests.map((request) => [request.method, request.url])).toEqual([
      ['POST', 'https://api.pintell.test/v1/contact-requests'],
    ]);
    expect(requests[0]?.body).toContain('"email":"jane@pearl.test"');
  });
});
