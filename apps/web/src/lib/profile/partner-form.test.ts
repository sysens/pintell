import type { Partner } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import {
  partnerFormSchema,
  partnerSummary,
  toPartnerFormValues,
  toPartnerInput,
} from './partner-form';

/** The partner of the M3 worked example: water projects as lead, turnover of $40M. */
const PARTNER: Partner = {
  id: '0b9e5f0a-3c11-4d43-9d1f-6f3b3a9a0c02',
  name: 'Fiktiv Water Consult GmbH',
  country: 'Germany',
  relationship: 'past_jv',
  capability: {
    scalars: { staff_total: 120, another_clients_key: 'kept' },
    collections: {
      contracts: [
        {
          title: 'Tashkent water supply supervision',
          consulting_value: { amount: 12_000_000, currency: 'USD' },
          firm_role: 'jv_lead',
          completed_year: 2023,
          value: { amount: 11_000_000, currency: 'USD' },
        },
      ],
      turnover: [{ year: 2024, total: { amount: 40_000_000, currency: 'USD' } }],
    },
  },
  updatedAt: '2026-10-01T09:00:00.000Z',
};

describe('partner form', () => {
  it('starts a new partner empty, as a prospective one, every collection undeclared', () => {
    const values = toPartnerFormValues(null);
    expect(values.name).toBe('');
    expect(values.relationship).toBe('prospective');
    expect(values.collections.contracts?.state).toBe('undeclared');
    expect(toPartnerInput({ ...values, name: '  Navoiy Roads  ' }, null)).toEqual({
      name: 'Navoiy Roads',
      country: null,
      relationship: 'prospective',
      capability: { scalars: {}, collections: {} },
    });
  });

  it('saves a stored partner unchanged, keeping what the form does not show', () => {
    const input = toPartnerInput(toPartnerFormValues(PARTNER), PARTNER);
    expect(input.name).toBe(PARTNER.name);
    expect(input.country).toBe('Germany');
    expect(input.relationship).toBe('past_jv');
    expect(input.capability.scalars).toEqual({ staff_total: 120, another_clients_key: 'kept' });
    expect(input.capability.collections.contracts).toEqual(
      PARTNER.capability.collections.contracts,
    );
    expect(input.capability.collections.turnover).toEqual(PARTNER.capability.collections.turnover);
  });

  it('checks the partner’s values by the company profile’s own rules', () => {
    const values = toPartnerFormValues(PARTNER);
    const turnover = values.collections.turnover;
    const broken = {
      ...values,
      name: ' ',
      collections: {
        ...values.collections,
        turnover: {
          state: 'rows' as const,
          rows: (turnover?.rows ?? []).map((row) => ({
            ...row,
            year: { value: '24', currency: '' },
          })),
        },
      },
    };
    const result = partnerFormSchema(2026).safeParse(broken);
    expect(result.success).toBe(false);
    const paths = result.error?.issues.map((issue) => issue.path.join('.')) ?? [];
    expect(paths).toContain('name');
    expect(paths).toContain('collections.turnover.rows.0.year.value');
    expect(partnerFormSchema(2026).safeParse(values).success).toBe(true);
  });

  it('summarises how much of the partner is declared', () => {
    expect(partnerSummary(PARTNER.capability)).toEqual({ projects: 1, turnoverYears: 1 });
    expect(partnerSummary({ scalars: {}, collections: {} })).toEqual({
      projects: 0,
      turnoverYears: 0,
    });
  });
});
