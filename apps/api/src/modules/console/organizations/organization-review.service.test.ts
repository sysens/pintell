import { describe, expect, it } from 'vitest';

import { AppError } from '../../../common/errors/app-error.js';
import { actor, NOW } from '../testing/console-fakes.js';
import {
  organizationReviewSetup,
  pendingOrganization as pending,
} from '../testing/organization-fakes.js';
import { planOrganizationUpdate } from './organization-review.service.js';

const setup = (options: { permifyFails?: boolean; row?: null } = {}) =>
  organizationReviewSetup({
    ...(options.row === null ? { rows: [] } : {}),
    ...(options.permifyFails === true ? { permifyFailsFor: ['org_acme'] } : {}),
  });

describe('OrganizationReviewService', () => {
  it('confirms: row, member notifications and audit, then the Permify attribute', async () => {
    const { service, audit, updates, notifications, writeAttributes, clearDecisions, capture } =
      setup();
    const detail = await service.update('org_acme', { status: 'confirmed' }, actor, NOW);

    expect(detail.status).toBe('confirmed');
    expect(updates).toEqual([
      {
        id: 'org_acme',
        change: {
          status: 'confirmed',
          reviewedByUserId: 'user_operator',
          reviewedAt: NOW,
          reviewNote: null,
        },
      },
    ]);
    expect(notifications).toEqual([
      {
        type: 'organization_confirmed',
        payload: { organizationId: 'org_acme', organizationName: 'Acme Consulting', note: null },
      },
    ]);
    expect(audit.actions()).toEqual(['organization.confirm']);
    expect(audit.entries[0]).toMatchObject({
      targetType: 'organization',
      targetId: 'org_acme',
      organizationId: 'org_acme',
      actorUserId: 'user_operator',
      client: { ip: '203.0.113.7', userAgent: 'vitest' },
      metadata: {
        changes: { status: { before: 'pending', after: 'confirmed' } },
        requestId: 'req-console-1',
      },
    });
    expect(writeAttributes).toHaveBeenCalledWith([
      { entity: { type: 'organization', id: 'org_acme' }, attribute: 'confirmed', value: true },
    ]);
    expect(clearDecisions).toHaveBeenCalledOnce();
    expect(capture).toHaveBeenCalledWith(
      expect.objectContaining({ event: 'organization_confirmed', organizationId: 'org_acme' }),
    );
  });

  it('rejects with the note the vendor is shown, and writes confirmed = false', async () => {
    const { service, audit, notifications, writeAttributes } = setup();
    await service.update(
      'org_acme',
      { status: 'rejected', note: 'Not a registered firm' },
      actor,
      NOW,
    );

    expect(audit.actions()).toEqual(['organization.reject']);
    expect(notifications[0]).toEqual({
      type: 'organization_rejected',
      payload: {
        organizationId: 'org_acme',
        organizationName: 'Acme Consulting',
        note: 'Not a registered firm',
      },
    });
    expect(writeAttributes).toHaveBeenCalledWith([
      { entity: { type: 'organization', id: 'org_acme' }, attribute: 'confirmed', value: false },
    ]);
  });

  it('answers 503 when Permify fails, and the same request repairs it without repeating writes', async () => {
    const failing = setup({ permifyFails: true });
    const error = await failing.service
      .update('org_acme', { status: 'confirmed' }, actor, NOW)
      .catch((caught: Error) => caught);
    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({ code: 'service_unavailable', status: 503 });
    // The decision is committed: the retry finds nothing left to write.
    expect(failing.updates).toHaveLength(1);
    expect(failing.notifications).toHaveLength(1);
    expect(failing.audit.entries).toHaveLength(1);
    expect(failing.clearDecisions).not.toHaveBeenCalled();

    failing.failing.clear();
    const retried = await failing.service.update('org_acme', { status: 'confirmed' }, actor, NOW);
    expect(retried.status).toBe('confirmed');
    expect(failing.updates).toHaveLength(1);
    expect(failing.notifications).toHaveLength(1);
    expect(failing.audit.entries).toHaveLength(1);
    expect(failing.writeAttributes).toHaveBeenCalledTimes(2);
    expect(failing.clearDecisions).toHaveBeenCalledOnce();
  });

  it('changes plan and token override without touching Permify or notifying anyone', async () => {
    const { service, audit, notifications, writeAttributes } = setup();
    const detail = await service.update(
      'org_acme',
      { plan: 'standard', tokenLimitOverride: 250_000 },
      actor,
      NOW,
    );
    expect(detail.plan).toBe('standard');
    expect(detail.tokenLimitOverride).toBe(250_000);
    expect(audit.actions()).toEqual(['organization.update']);
    expect(audit.entries[0]?.metadata).toMatchObject({
      changes: {
        plan: { before: 'trial', after: 'standard' },
        tokenLimitOverride: { before: null, after: 250_000 },
      },
    });
    expect(notifications).toEqual([]);
    expect(writeAttributes).not.toHaveBeenCalled();
  });

  it('is 404 for an unknown or deleted organization', async () => {
    const { service } = setup({ row: null });
    await expect(
      service.update('org_gone', { plan: 'standard' }, actor, NOW),
    ).rejects.toMatchObject({
      code: 'not_found',
      status: 404,
    });
  });
});

describe('planOrganizationUpdate', () => {
  it('plans nothing for a request that repeats the stored state', () => {
    const confirmed = { ...pending, status: 'confirmed' as const, reviewNote: 'ok' };
    const plan = planOrganizationUpdate(confirmed, { status: 'confirmed', note: 'ok' }, 'u', NOW);
    expect(plan).toEqual({
      change: {},
      decision: null,
      action: 'organization.update',
      changes: {},
    });
  });

  it('clears an override back to the plan policy with null', () => {
    const overridden = { ...pending, tokenLimitOverride: 10 };
    const plan = planOrganizationUpdate(overridden, { tokenLimitOverride: null }, 'u', NOW);
    expect(plan.change).toEqual({ tokenLimitOverride: null });
  });
});
