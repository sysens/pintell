import { consoleVendorProfileSchema } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { NOW } from '../testing/console-fakes.js';
import { type ActivityReads, OrganizationsService } from './organizations.service.js';
import { toConsoleVendorProfile, type VendorProfileRow } from './vendor-profile.js';

function profileRow(overrides: Partial<VendorProfileRow> = {}): VendorProfileRow {
  return {
    organizationId: 'org_acme',
    kind: 'firm',
    country: 'Uzbekistan',
    consentedAt: NOW,
    capability: {
      scalars: { annual_turnover_avg: { amount: 2_500_000, currency: 'USD' }, not_debarred: true },
      collections: { contracts: [{ description: 'Road design', value: null }], experts: [] },
    },
    sectors: ['consulting', 'retired_sector'],
    countries: ['Uzbekistan', ' ', 'Kazakhstan'],
    createdAt: new Date('2026-09-01T08:00:00Z'),
    updatedAt: NOW,
    updatedById: 'user_admin',
    updatedByName: 'Aziz',
    ...overrides,
  };
}

function service(row: VendorProfileRow | null) {
  const unused = () => Promise.reject(new Error('not used'));
  const activity: ActivityReads = {
    members: unused,
    usage: unused,
    policy: unused,
    questions: unused,
    nextTurns: unused,
    vendorProfile: () => Promise.resolve(row),
  };
  return new OrganizationsService({ list: unused, summary: unused, find: unused }, activity);
}

describe('OrganizationsService.vendorProfile', () => {
  it('reads the declarations as stored, collections declared empty included', async () => {
    const profile = await service(profileRow()).vendorProfile('org_acme');
    expect(consoleVendorProfileSchema.parse(profile)).toEqual(profile);
    expect(profile).toMatchObject({
      kind: 'firm',
      updatedAt: NOW.toISOString(),
      updatedBy: { id: 'user_admin', name: 'Aziz' },
    });
    expect(profile.capability.collections.experts).toEqual([]);
    expect(profile.capability.scalars.not_debarred).toBe(true);
  });

  it('drops sectors and countries the current vocabulary no longer accepts', async () => {
    const profile = await service(profileRow()).vendorProfile('org_acme');
    expect(profile.sectors).toEqual(['consulting']);
    expect(profile.countries).toEqual(['Uzbekistan', 'Kazakhstan']);
  });

  it('reads a never-saved profile as nothing declared, with no kind assumed', async () => {
    const profile = await service(
      profileRow({
        kind: null,
        capability: null,
        sectors: null,
        countries: null,
        createdAt: null,
        updatedAt: null,
        updatedById: null,
        updatedByName: null,
        consentedAt: null,
      }),
    ).vendorProfile('org_acme');
    expect(profile).toMatchObject({
      kind: null,
      sectors: [],
      countries: [],
      capability: { scalars: {}, collections: {} },
      updatedAt: null,
      updatedBy: null,
    });
  });

  it('is 404 for an organization that does not exist', async () => {
    await expect(service(null).vendorProfile('org_missing')).rejects.toMatchObject({
      code: 'not_found',
    });
  });

  it('fails loudly on a stored capability that no longer validates', () => {
    const broken = profileRow({
      capability: { scalars: { '': 1 }, collections: {} },
    });
    expect(() => toConsoleVendorProfile(broken)).toThrow();
  });
});
