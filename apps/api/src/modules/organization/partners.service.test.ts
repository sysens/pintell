import { MAX_PARTNERS, type PartnerInput } from '@pintell/contracts';
import type { Executor } from '@pintell/db';
import { describe, expect, it } from 'vitest';

import type { Principal } from '../../common/auth/principal.js';
import type { AuditEntry, ClientInfo } from '../../infrastructure/audit/audit.service.js';
import { stubTransaction } from '../member/testing/stubs.js';
import type { PartnerRow, PartnerValues } from './partners.repository.js';
import { PartnersService, type PartnerStore } from './partners.service.js';

const NOW = new Date('2026-10-06T10:00:00Z');
const principal: Principal = {
  userId: 'user_1',
  sessionId: 'sess_1',
  organizationId: 'org_1',
  organizationRole: 'admin',
};
const client: ClientInfo = { ip: null, userAgent: null };

class MemoryPartners implements PartnerStore {
  readonly rows: PartnerRow[] = [];
  transaction<Result>(work: (tx: Executor) => Promise<Result>): Promise<Result> {
    return stubTransaction(work);
  }
  lockOrganization(): Promise<void> {
    return Promise.resolve();
  }
  list(organizationId: string): Promise<PartnerRow[]> {
    return Promise.resolve(this.rows.filter((row) => row.organizationId === organizationId));
  }
  find(organizationId: string, id: string): Promise<PartnerRow | null> {
    const row = this.rows.find((r) => r.organizationId === organizationId && r.id === id);
    return Promise.resolve(row ?? null);
  }
  count(organizationId: string): Promise<number> {
    return Promise.resolve(this.rows.filter((row) => row.organizationId === organizationId).length);
  }
  create(organizationId: string, values: PartnerValues): Promise<PartnerRow> {
    const row: PartnerRow = {
      id: `p-${String(this.rows.length + 1)}`,
      organizationId,
      name: values.name,
      country: values.country ?? null,
      relationship: values.relationship,
      capability: values.capability ?? { scalars: {}, collections: {} },
      createdAt: NOW,
      updatedAt: NOW,
    };
    this.rows.push(row);
    return Promise.resolve(row);
  }
  update(
    organizationId: string,
    id: string,
    values: PartnerValues,
    now: Date,
  ): Promise<PartnerRow | null> {
    const row = this.rows.find((r) => r.organizationId === organizationId && r.id === id);
    if (row !== undefined) {
      Object.assign(row, values, { updatedAt: now });
    }
    return Promise.resolve(row ?? null);
  }
  remove(organizationId: string, id: string): Promise<boolean> {
    const index = this.rows.findIndex((r) => r.organizationId === organizationId && r.id === id);
    if (index >= 0) {
      this.rows.splice(index, 1);
    }
    return Promise.resolve(index >= 0);
  }
}

const input: PartnerInput = {
  name: 'Fiktiv Water Consult GmbH',
  country: 'Germany',
  relationship: 'prospective',
  capability: {
    scalars: { annual_turnover_avg: { amount: 40_000_000, currency: 'USD' } },
    collections: { contracts: [{ contract_number: 'W-12', firm_role: 'jv_lead' }] },
  },
};

function setup() {
  const store = new MemoryPartners();
  const audit: AuditEntry[] = [];
  const record = (entry: AuditEntry): Promise<void> => {
    audit.push(entry);
    return Promise.resolve();
  };
  const evidence = { storedIds: () => Promise.resolve(new Set(['d1'])) };
  return { store, audit, service: new PartnersService(store, evidence, { record }) };
}

describe('PartnersService', () => {
  it('keeps a partner in the profile vocabulary and audits every change', async () => {
    const { service, audit } = setup();
    const created = await service.create(principal, 'org_1', input, client);
    expect(created).toMatchObject({ name: input.name, relationship: 'prospective' });
    await service.update(principal, 'org_1', created.id, { ...input, country: 'DE' }, client, NOW);
    expect((await service.list('org_1')).items[0]?.country).toBe('DE');
    await service.remove(principal, 'org_1', created.id, client);
    expect(audit.map((entry) => entry.action)).toEqual([
      'partner.create',
      'partner.update',
      'partner.delete',
    ]);
  });

  it('refuses a code outside its vocabulary and evidence the firm does not hold', async () => {
    const { service } = setup();
    const wrong: PartnerInput = {
      ...input,
      capability: {
        scalars: {},
        collections: { contracts: [{ firm_role: 'leader', evidence_ids: ['d9'] }] },
      },
    };
    await expect(service.create(principal, 'org_1', wrong, client)).rejects.toMatchObject({
      status: 422,
    });
  });

  it('never reaches another organization’s partner, and caps the list', async () => {
    const { service, store } = setup();
    const created = await service.create(principal, 'org_1', input, client);
    await expect(service.remove(principal, 'org_2', created.id, client)).rejects.toMatchObject({
      status: 404,
    });
    for (let index = store.rows.length; index < MAX_PARTNERS; index += 1) {
      await service.create(principal, 'org_1', input, client);
    }
    await expect(service.create(principal, 'org_1', input, client)).rejects.toMatchObject({
      status: 409,
    });
  });
});
