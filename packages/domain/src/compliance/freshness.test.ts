import type { VendorCapability } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { memberSubject, singleBid } from './bid.js';
import { evaluateNode } from './evaluate.js';
import { staleFacts } from './freshness.js';
import { systemGates } from './gates/gates.js';

const NOW = new Date('2026-10-06T09:00:00Z');

const profile: VendorCapability = {
  scalars: {},
  collections: {
    registrations: [
      {
        system: 'ADB_CMS',
        status: 'active',
        registration_id: 'CMS-1',
        checked_at: '2026-08-01',
        evidence_ids: ['d-cms'],
      },
      {
        system: 'EBRD_ECEPP',
        status: 'active',
        registration_id: 'E-2',
        checked_at: '2026-09-30',
        evidence_ids: ['d-e'],
      },
    ],
    certificates: [
      { code: 'iso_9001', valid_until_year: 2025, evidence_ids: ['d1'] },
      { code: 'iso_14001', valid_until_year: 2028, evidence_ids: ['d2'] },
    ],
    turnover: [{ year: 2024, total: { amount: 1_000_000, currency: 'USD' } }],
    contracts: [
      { contract_number: 'SWS/CS/01', status: 'ongoing', completed_year: 2025 },
      { contract_number: 'SWS/CS/02', status: 'ongoing', completed_year: 2027 },
    ],
  },
};

describe('staleFacts', () => {
  it('names what time has overtaken, and nothing that is still current', () => {
    expect(staleFacts(profile, NOW)).toEqual([
      { kind: 'registration_check', subject: 'ADB_CMS' },
      { kind: 'certificate_expired', subject: 'iso_9001' },
      { kind: 'turnover_missing', subject: '2025' },
      { kind: 'contract_status', subject: 'SWS/CS/01' },
    ]);
  });

  it('asks for last year’s turnover only once statements are due', () => {
    const spring = new Date('2026-03-01T00:00:00Z');
    expect(staleFacts(profile, spring).map((fact) => fact.kind)).not.toContain('turnover_missing');
  });
});

describe('stale facts in a verdict', () => {
  it('holds a registration checked over a month ago open at the gate', () => {
    const gates = systemGates({
      bank: 'adb',
      deadlineAt: null,
      now: NOW,
      capability: profile,
      bidderKind: 'firm',
      tenderRules: null,
    });
    expect(gates.find((gate) => gate.kind === 'registration')).toMatchObject({
      verdict: 'unknown',
      reason: 'registration_stale',
    });
  });

  it('never counts a certificate past its validity: it is asked about, not refused', () => {
    const subject = memberSubject(singleBid(profile), 0, false, { referenceYear: 2026 });
    const iso9001 = evaluateNode(
      {
        kind: 'exists',
        entity: 'certificates',
        where: [{ field: 'code', op: '==', value: 'iso_9001' }],
      },
      subject,
      { fx: null, referenceYear: 2026 },
    );
    expect(iso9001.verdict).toBe('unknown');
    expect(iso9001.unknownReason).toBe('stale_fact');
  });
});
