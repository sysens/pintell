import type { JsonValue } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { type PeopleDataCall, TregClient } from './people-data.js';

const CALL: PeopleDataCall = {
  tool: 'treg.people.email.find',
  body: { linkedin_url: 'https://www.linkedin.com/in/someone' },
  maxCostUsd: 0.25,
  customer: 'org_2abc/DEF',
  headers: { 'X-Treg-Route-Verify': 'true' },
  idempotencyKey: 'job-1:treg.people.email.find',
};

function gateway(status: number, body: JsonValue, headers: Record<string, string> = {}) {
  const sent: { url: string; init: RequestInit }[] = [];
  const fetcher = ((url: string, init: RequestInit) => {
    sent.push({ url, init });
    return Promise.resolve(
      new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers }),
    );
  }) as typeof fetch;
  return { client: new TregClient('test-token', fetcher), sent };
}

describe('TregClient', () => {
  it('posts the tool`s body with the token, the ceiling, the repeat key and whom it is for', async () => {
    const { client, sent } = gateway(200, { output: {}, raw: null, _treg: {} });
    await client.call(CALL);
    expect(sent[0]?.url).toBe('https://treg.to/call/treg.people.email.find');
    expect(sent[0]?.init.method).toBe('POST');
    expect(sent[0]?.init.body).toBe('{"linkedin_url":"https://www.linkedin.com/in/someone"}');
    expect(sent[0]?.init.headers).toMatchObject({
      'X-Treg-Token': 'test-token',
      'X-Treg-Route-Max-Cost': '0.25',
      'X-Treg-Route-Verify': 'true',
      'Idempotency-Key': 'job-1:treg.people.email.find',
      // A tag takes letters, digits and `._-:` only.
      'X-Treg-Meta': 'customer=org_2abc_DEF, feature=expert-lookup',
    });
  });

  it('reads the answer, who served it, its check and what it cost', async () => {
    const { client } = gateway(
      200,
      {
        output: { email: 'a@b.example' },
        raw: { any: 'shape' },
        _treg: { provider: 'provider-a', verification: { verdict: 'valid' } },
      },
      { 'x-treg-cost-micro': '5000', 'x-treg-call-id': 'call-9' },
    );
    expect(await client.call(CALL)).toEqual({
      ok: true,
      output: { email: 'a@b.example' },
      raw: { any: 'shape' },
      provider: 'provider-a',
      verdict: 'valid',
      confirmedBy: null,
      costMicro: 5000,
      callId: 'call-9',
    });
  });

  it('names the second provider that returned the same contact, and none when none agreed', async () => {
    const agreed = gateway(200, {
      output: { email: 'a@b.example' },
      _treg: { confirmation: { field: 'email', confirmed: true, confirmed_by: 'provider-c' } },
    });
    expect(await agreed.client.call(CALL)).toMatchObject({ confirmedBy: 'provider-c' });
    const alone = gateway(200, {
      output: { email: 'a@b.example' },
      _treg: { confirmation: { field: 'email', confirmed: false, confirmed_by: 'provider-c' } },
    });
    expect(await alone.client.call(CALL)).toMatchObject({ confirmedBy: null });
  });

  it('reports a refusal by the gateway`s own word, and a provider still working as pending', async () => {
    const refused = gateway(402, { error: 'insufficient_balance', topup_url: 'https://treg.to/x' });
    expect(await refused.client.call(CALL)).toEqual({
      ok: false,
      status: 402,
      code: 'insufficient_balance',
      costMicro: 0,
      callId: null,
    });
    const pending = gateway(202, { _treg: { outcome: 'pending' } });
    expect(await pending.client.call(CALL)).toMatchObject({
      ok: false,
      status: 202,
      code: 'pending',
    });
    const page = gateway(503, '<html>busy</html>');
    expect(await page.client.call(CALL)).toMatchObject({ ok: false, status: 503, code: 'refused' });
  });

  it('takes no answer at all for a failure, not an exception', async () => {
    const fetcher = (() => Promise.reject(new TypeError('fetch failed'))) as typeof fetch;
    expect(await new TregClient('test-token', fetcher).call(CALL)).toEqual({
      ok: false,
      status: 0,
      code: 'network',
      costMicro: 0,
      callId: null,
    });
  });

  it('reads a miss as an answer with nothing in it', async () => {
    const { client } = gateway(200, { output: { email: null }, _treg: { outcome: 'miss' } });
    expect(await client.call(CALL)).toMatchObject({
      ok: true,
      output: { email: null },
      provider: null,
      verdict: null,
      costMicro: 0,
    });
  });
});
