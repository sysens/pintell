import type { VendorProfile } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { withoutEvidence } from './evidence';
import { profileFormSchema, toFormValues, toProfileInput } from './form';
import { formWithoutEvidence } from './form-evidence';

const STORED: VendorProfile = {
  organizationId: 'org_1',
  name: 'Navoiy Muhandislik MChJ',
  kind: 'firm',
  country: 'Uzbekistan',
  sectors: ['consulting'],
  countries: ['Uzbekistan'],
  capability: {
    scalars: {
      ownership_type: 'private_domestic',
      core_business: ['consulting_engineering', 'supervision'],
      date_established: '2009-04-12',
      former_names: ['Navoiy Loyiha', 'NLI'],
      not_debarred: true,
    },
    collections: {
      contracts: [
        {
          title: 'Bukhara water supply',
          firm_role: 'jv_lead',
          services: ['construction_supervision', 'project_management'],
          evidence_ids: ['d1', 'd2'],
        },
      ],
    },
    // `staff_scan` is no scalar the editor shows: kept as stored.
    evidence: { date_established: ['d1'], staff_scan: ['d3'] },
  },
  updatedAt: '2026-10-01T08:00:00Z',
};

const schema = profileFormSchema(2026, 'company');

describe('profile form: codes, lists and dates', () => {
  it('reads codes and lists one per line and writes them back as arrays', () => {
    const values = toFormValues(STORED, 'company');
    expect(values.scalars.ownership_type).toEqual({ value: 'private_domestic', currency: '' });
    expect(values.scalars.core_business?.value).toBe('consulting_engineering\nsupervision');
    expect(values.scalars.former_names?.value).toBe('Navoiy Loyiha\nNLI');
    expect(values.collections.contracts?.rows[0]?.services?.value).toBe(
      'construction_supervision\nproject_management',
    );
    expect(schema.safeParse(values).success).toBe(true);
    const input = toProfileInput(values, STORED, 'company');
    expect(input.capability.scalars).toMatchObject({
      ownership_type: 'private_domestic',
      core_business: ['consulting_engineering', 'supervision'],
      date_established: '2009-04-12',
      former_names: ['Navoiy Loyiha', 'NLI'],
    });
    expect(input.capability.collections.contracts).toEqual(STORED.capability.collections.contracts);
  });

  it('refuses a code outside its vocabulary and a date that does not exist', () => {
    const values = toFormValues(STORED, 'company');
    const result = schema.safeParse({
      ...values,
      scalars: {
        ...values.scalars,
        ownership_type: { value: 'family business', currency: '' },
        core_business: { value: 'supervision\nroads', currency: '' },
        date_established: { value: '2009-13-40', currency: '' },
      },
    });
    expect(result.error?.issues.map((issue) => [issue.path.join('.'), issue.message])).toEqual([
      ['scalars.date_established.value', 'date'],
      ['scalars.ownership_type.value', 'code'],
      ['scalars.core_business.value', 'code'],
    ]);
  });
});

describe('profile form: evidence behind a fact', () => {
  it('offers evidence for every value but a declaration', () => {
    const values = toFormValues(STORED, 'company');
    expect(values.evidence.date_established).toEqual({ value: 'd1', currency: '' });
    expect(values.evidence.registration_number).toEqual({ value: '', currency: '' });
    expect('not_debarred' in values.evidence).toBe(false);
    expect('staff_scan' in values.evidence).toBe(false);
  });

  it('writes capability.evidence: chosen documents per value, other keys kept', () => {
    const values = toFormValues(STORED, 'company');
    const input = toProfileInput(
      {
        ...values,
        evidence: {
          ...values.evidence,
          date_established: { value: '', currency: '' },
          registration_number: { value: 'd4\nd5', currency: '' },
        },
      },
      STORED,
      'company',
    );
    expect(input.capability.evidence).toEqual({
      staff_scan: ['d3'],
      registration_number: ['d4', 'd5'],
    });
  });

  it('leaves capability.evidence out when no fact cites a document', () => {
    const bare: VendorProfile = {
      ...STORED,
      capability: { scalars: {}, collections: {} },
    };
    expect(
      'evidence' in toProfileInput(toFormValues(bare, 'company'), bare, 'company').capability,
    ).toBe(false);
  });

  it('unlinks a deleted document from the stored profile and from the form', () => {
    const stored = withoutEvidence(STORED, 'd1');
    expect(stored.capability.evidence).toEqual({ date_established: [], staff_scan: ['d3'] });
    expect(stored.capability.collections.contracts?.[0]?.evidence_ids).toEqual(['d2']);
    const values = formWithoutEvidence(toFormValues(STORED, 'company'), 'd1');
    expect(values.evidence.date_established?.value).toBe('');
    expect(values.collections.contracts?.rows[0]?.evidence_ids?.value).toBe('d2');
  });
});
