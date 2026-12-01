import { describe, expect, it } from 'vitest';

import { countedRun, isAccountRefusal, type StoredExtractionRun } from './extraction-state.js';

const run = (overrides: Partial<StoredExtractionRun> = {}): StoredExtractionRun => ({
  noticeId: 'OP-1',
  layers: ['L1', 'L2', 'L3'],
  status: 'degraded',
  createdAt: new Date('2026-10-01T00:00:00.000Z'),
  failedLayers: ['L3'],
  ...overrides,
});

describe('countedRun', () => {
  it('counts a run nothing interrupted as it is', () => {
    const plain = run();
    expect(countedRun(plain, [])).toBe(plain);
  });

  it('drops a cut-off layer, so it is neither read nor tried, and keeps what the rest read', () => {
    expect(countedRun(run(), ['L3'])).toMatchObject({
      layers: ['L1', 'L2'],
      failedLayers: [],
      status: 'ok',
    });
  });

  it('keeps a real failure beside the cut-off one', () => {
    expect(countedRun(run({ failedLayers: ['L2', 'L3'] }), ['L3'])).toMatchObject({
      layers: ['L1', 'L2'],
      failedLayers: ['L2'],
      status: 'degraded',
    });
  });

  it('takes a rule pass that found nothing for read when only the cut went wrong', () => {
    expect(
      countedRun(run({ layers: ['L1', 'L2'], status: 'failed', failedLayers: ['L2'] }), ['L2']),
    ).toMatchObject({ layers: ['L1'], status: 'ok' });
  });

  it('leaves a run that was all interruption out of the history', () => {
    expect(countedRun(run({ layers: ['L3'], status: 'failed' }), ['L3'])).toBeNull();
  });
});

describe('isAccountRefusal', () => {
  it('knows the account’s refusals, as a run and as a layer write them', () => {
    expect(isAccountRefusal('L3: payment_required: 402 Insufficient balance')).toBe(true);
    expect(isAccountRefusal('payment_required: 402 {"error":{"type":"insufficient_funds"}}')).toBe(
      true,
    );
    expect(isAccountRefusal('L2: authentication: invalid x-api-key')).toBe(true);
    expect(isAccountRefusal('permission_denied: 403 no access to this model')).toBe(true);
  });

  it('leaves every other failure to count', () => {
    expect(isAccountRefusal('L2: server_error: 502 Unable to read from stream')).toBe(false);
    expect(isAccountRefusal('L3: invalid_json: Unterminated string')).toBe(false);
    expect(isAccountRefusal('L2: bad_request: 400 mentions payment_required:in passing')).toBe(
      false,
    );
    expect(isAccountRefusal('Error: connection lost')).toBe(false);
    expect(isAccountRefusal(null)).toBe(false);
  });
});
