/**
 * The people-data gateway (treg, https://treg.to): one token reaches the
 * profile, email and web-search tools of many providers. A routed tool
 * (`treg.<job>`) asks its providers one after another, cheapest first, until
 * one answers, and bills only what answered — within the ceiling each call
 * names. The provider credentials stay with the gateway.
 */

import { type JsonObject, type JsonValue, jsonValueSchema } from '@pintell/contracts';

/** One call to a tool of the gateway. */
export interface PeopleDataCall {
  /** The tool's catalogue id, e.g. `treg.people.email.find`. */
  readonly tool: string;
  readonly body: JsonObject;
  /** USD ceiling of the whole call, the providers that missed included. */
  readonly maxCostUsd: number;
  /** Whom the call is made for: the gateway's ledger groups spend by it. */
  readonly customer: string;
  /** Routing options of the gateway (`X-Treg-Route-*`). */
  readonly headers?: Readonly<Record<string, string>>;
  /** A repeat with the same key returns the first answer and bills nothing. */
  readonly idempotencyKey: string;
  readonly signal?: AbortSignal;
}

export interface PeopleDataAnswer {
  readonly ok: true;
  /** The gateway's own fields, the same whichever provider answered. */
  readonly output: JsonObject;
  /** The provider's answer in its own shape. */
  readonly raw: JsonValue;
  /** The provider that answered, as the gateway names it. */
  readonly provider: string | null;
  /** The gateway's check of a found contact (`valid`, `invalid`, …); null when none was made. */
  readonly verdict: string | null;
  /** A second provider that returned the same contact, when the call asked for one to agree. */
  readonly confirmedBy: string | null;
  /** Micro-USD charged for the call. */
  readonly costMicro: number;
  readonly callId: string | null;
}

export interface PeopleDataFailure {
  readonly ok: false;
  /** The HTTP status, or 0 when no answer came. */
  readonly status: number;
  /** The gateway's error word (`insufficient_balance`, `route_max_cost`, …) or `network`. */
  readonly code: string;
  readonly costMicro: number;
  readonly callId: string | null;
}

export type PeopleDataResult = PeopleDataAnswer | PeopleDataFailure;

export abstract class PeopleData {
  abstract call(call: PeopleDataCall): Promise<PeopleDataResult>;
}

/** A provider polled by the gateway answers within a minute or is given up on. */
const CALL_TIMEOUT_MS = 100_000;
const FEATURE_TAG = 'feature=expert-lookup';

function isRecord(value: JsonValue | undefined): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: JsonValue | undefined): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

/** A tag value the gateway accepts: letters, digits and `._-:`, at most 128 characters. */
function tagValue(value: string): string {
  return value.replace(/[^A-Za-z0-9._:-]/gu, '_').slice(0, 128);
}

export class TregClient extends PeopleData {
  constructor(
    private readonly token: string,
    private readonly fetcher: typeof fetch = fetch,
    private readonly baseUrl = 'https://treg.to',
  ) {
    super();
  }

  async call(call: PeopleDataCall): Promise<PeopleDataResult> {
    const timeout = AbortSignal.timeout(CALL_TIMEOUT_MS);
    let response: Response;
    try {
      response = await this.fetcher(`${this.baseUrl}/call/${call.tool}`, {
        method: 'POST',
        headers: {
          ...call.headers,
          'content-type': 'application/json',
          'X-Treg-Token': this.token,
          'X-Treg-Meta': `customer=${tagValue(call.customer)}, ${FEATURE_TAG}`,
          'X-Treg-Route-Max-Cost': String(call.maxCostUsd),
          'Idempotency-Key': call.idempotencyKey,
        },
        body: JSON.stringify(call.body),
        signal: call.signal === undefined ? timeout : AbortSignal.any([call.signal, timeout]),
      });
    } catch {
      // A cancelled job is the caller's to notice; to this call it is no answer.
      return { ok: false, status: 0, code: 'network', costMicro: 0, callId: null };
    }
    const callId = response.headers.get('x-treg-call-id');
    const charged = Number(response.headers.get('x-treg-cost-micro') ?? 0);
    const costMicro = Number.isFinite(charged) && charged > 0 ? Math.round(charged) : 0;
    // Not JSON (an edge page, or nothing at all) reads as an empty answer.
    const body = jsonValueSchema.safeParse(await response.json().catch(() => null));
    const answer = body.success && isRecord(body.data) ? body.data : {};
    // 202 is a provider still working: its answer may come, but not to this call.
    if (response.status !== 200) {
      const code = text(answer.error) ?? (response.status === 202 ? 'pending' : 'refused');
      return { ok: false, status: response.status, code, costMicro, callId };
    }
    const meta = isRecord(answer._treg) ? answer._treg : {};
    const verification = isRecord(meta.verification) ? meta.verification : {};
    const confirmation = isRecord(meta.confirmation) ? meta.confirmation : {};
    return {
      ok: true,
      output: isRecord(answer.output) ? answer.output : {},
      raw: answer.raw ?? null,
      provider: text(meta.provider) ?? text(response.headers.get('x-treg-served-by')),
      verdict: text(verification.verdict),
      confirmedBy: confirmation.confirmed === true ? text(confirmation.confirmed_by) : null,
      costMicro,
      callId,
    };
  }
}
