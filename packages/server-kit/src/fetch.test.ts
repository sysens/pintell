import { getGlobalDispatcher, MockAgent, setGlobalDispatcher } from 'undici';
import { afterEach, describe, expect, it } from 'vitest';

import { installUndiciFetch } from './fetch.js';

const original = getGlobalDispatcher();

afterEach(() => {
  setGlobalDispatcher(original);
});

describe('installUndiciFetch', () => {
  it('keeps response headers while undici owns the global dispatcher', async () => {
    const agent = new MockAgent();
    agent.disableNetConnect();
    agent
      .get('https://api.example.test')
      .intercept({ path: '/v1/users/u1' })
      .reply(
        200,
        { object: 'user', id: 'u1' },
        { headers: { 'content-type': 'application/json' } },
      );
    setGlobalDispatcher(agent);
    installUndiciFetch();

    const response = await fetch('https://api.example.test/v1/users/u1');

    expect(response.headers.get('content-type')).toBe('application/json');
    expect(await response.json()).toEqual({ object: 'user', id: 'u1' });
  });
});
