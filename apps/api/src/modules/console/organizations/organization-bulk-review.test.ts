import { bulkOrganizationReviewBodySchema } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { actor, NOW } from '../testing/console-fakes.js';
import { organizationReviewSetup, pendingOrganization } from '../testing/organization-fakes.js';
import type { OrganizationRow } from './organizations.repository.js';

const beta: OrganizationRow = { ...pendingOrganization, id: 'org_beta', name: 'Beta LLC' };
const confirmed: OrganizationRow = {
  ...pendingOrganization,
  id: 'org_gamma',
  name: 'Gamma',
  status: 'confirmed',
  reviewNote: 'Checked in person',
};

describe('OrganizationReviewService.reviewMany', () => {
  it('confirms each pending organization as a single decision would', async () => {
    const { service, audit, notifications, writeAttributes, rows } = organizationReviewSetup({
      rows: [pendingOrganization, beta],
    });
    const response = await service.reviewMany(
      { ids: ['org_acme', 'org_beta'], status: 'confirmed' },
      actor,
      NOW,
    );
    expect(response.results).toEqual([
      { id: 'org_acme', outcome: 'updated' },
      { id: 'org_beta', outcome: 'updated' },
    ]);
    expect(audit.actions()).toEqual(['organization.confirm', 'organization.confirm']);
    expect(notifications.map((notice) => notice.type)).toEqual([
      'organization_confirmed',
      'organization_confirmed',
    ]);
    expect(writeAttributes).toHaveBeenCalledTimes(2);
    expect(rows.get('org_beta')?.status).toBe('confirmed');
  });

  it('leaves an organization already in that state untouched, but re-writes its attribute', async () => {
    const { service, audit, updates, writeAttributes, rows } = organizationReviewSetup({
      rows: [confirmed],
    });
    const response = await service.reviewMany(
      { ids: ['org_gamma'], status: 'confirmed', note: 'Bulk approval' },
      actor,
      NOW,
    );
    expect(response.results).toEqual([{ id: 'org_gamma', outcome: 'unchanged' }]);
    expect(updates).toEqual([]);
    expect(audit.entries).toEqual([]);
    expect(rows.get('org_gamma')?.reviewNote).toBe('Checked in person');
    expect(writeAttributes).toHaveBeenCalledOnce();
  });

  it('rejects with the shared note', async () => {
    const { service, notifications } = organizationReviewSetup({ rows: [pendingOrganization] });
    await service.reviewMany(
      { ids: ['org_acme'], status: 'rejected', note: 'Not a registered firm' },
      actor,
      NOW,
    );
    expect(notifications[0]?.payload).toMatchObject({ note: 'Not a registered firm' });
  });

  it('reports missing organizations and Permify failures per row, and carries on', async () => {
    const { service, audit } = organizationReviewSetup({
      rows: [pendingOrganization, beta],
      permifyFailsFor: ['org_acme'],
    });
    const response = await service.reviewMany(
      { ids: ['org_acme', 'org_gone', 'org_beta'], status: 'confirmed' },
      actor,
      NOW,
    );
    expect(response.results).toEqual([
      { id: 'org_acme', outcome: 'failed' },
      { id: 'org_gone', outcome: 'not_found' },
      { id: 'org_beta', outcome: 'updated' },
    ]);
    // The failed decision is committed; repeating the request only finishes Permify.
    expect(audit.actions()).toEqual(['organization.confirm', 'organization.confirm']);
  });
});

describe('bulkOrganizationReviewBodySchema', () => {
  it('requires a note to reject, unique ids and at least one', () => {
    expect(
      bulkOrganizationReviewBodySchema.safeParse({ ids: ['org_a'], status: 'rejected' }).success,
    ).toBe(false);
    expect(
      bulkOrganizationReviewBodySchema.safeParse({ ids: ['org_a', 'org_a'], status: 'confirmed' })
        .success,
    ).toBe(false);
    expect(
      bulkOrganizationReviewBodySchema.safeParse({ ids: [], status: 'confirmed' }).success,
    ).toBe(false);
    expect(
      bulkOrganizationReviewBodySchema.safeParse({ ids: ['org_a'], status: 'pending' }).success,
    ).toBe(false);
  });
});
