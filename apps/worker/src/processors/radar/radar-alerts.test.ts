import type { RadarResult } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { highCodes, radarAlertRows } from './radar-alerts.js';

const result = (
  code: RadarResult['code'],
  severity: RadarResult['severity'],
  outcome: RadarResult['outcome'] = 'signal',
): RadarResult => ({
  code,
  scope: 'notice',
  basis: 'rule',
  outcome,
  severity,
  reason: null,
  checked: {},
  findings: [],
});

const NOW = new Date('2026-12-02T05:30:00Z');

describe('radar alerts', () => {
  it('names only the checks that raised a high signal', () => {
    expect(
      highCodes([
        result('submission_period', 'high'),
        result('webmail_contact', 'medium'),
        result('deadline_text', null, 'clear'),
        result('single_bid', 'high'),
      ]),
    ).toEqual(['submission_period', 'single_bid']);
  });

  it('writes one notification per member of each organization that checked the tender', () => {
    const rows = radarAlertRows(
      [
        { organizationId: 'org-a', noticeId: 'OP00463901', title: 'Feasibility study' },
        { organizationId: 'org-b', noticeId: 'OP00463901', title: null },
      ],
      [
        { organizationId: 'org-a', userId: 'u1' },
        { organizationId: 'org-a', userId: 'u2' },
        { organizationId: 'org-b', userId: 'u3' },
        { organizationId: 'org-c', userId: 'u4' },
      ],
      new Map([['OP00463901', ['submission_period'] as const]]),
      NOW,
    );
    expect(rows.map((row) => [row.organizationId, row.userId])).toEqual([
      ['org-a', 'u1'],
      ['org-a', 'u2'],
      ['org-b', 'u3'],
    ]);
    expect(rows[0]).toMatchObject({
      type: 'radar_signal',
      payload: { noticeId: 'OP00463901', title: 'Feasibility study', codes: ['submission_period'] },
    });
    expect(rows[2]?.payload).toMatchObject({ title: 'OP00463901' });
  });

  it('writes nothing for a tender without a high check', () => {
    expect(
      radarAlertRows(
        [{ organizationId: 'org-a', noticeId: 'OP1', title: 'x' }],
        [{ organizationId: 'org-a', userId: 'u1' }],
        new Map(),
        NOW,
      ),
    ).toEqual([]);
  });
});
