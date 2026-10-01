import { Reflector } from '@nestjs/core';
import { AuthzUnavailableError, type CheckInput, type EntityType } from '@pintell/authz';
import { describe, expect, it } from 'vitest';

import { httpContext, type Handler } from '../../testing/http-context.js';
import type { Principal } from '../auth/principal.js';
import { AppError } from '../errors/app-error.js';
import {
  RequireConsoleModule,
  RequireOrganization,
  RequireOrganizationAdmin,
  RequireOrganizationOrConsoleModule,
  RequirePlatformAdmin,
} from './access.decorators.js';
import { AccessPolicy, type PermissionChecker } from './access-policy.service.js';
import { AuthorizationGuard } from './authorization.guard.js';
import { type OrganizationState, OrganizationStatusLookup } from './organization-status.js';

class ProductController {
  open(this: void): void {
    return undefined;
  }

  @RequireOrganization()
  tenders(this: void): void {
    return undefined;
  }

  @RequireOrganization({ allowUnconfirmed: true })
  profile(this: void): void {
    return undefined;
  }

  @RequireOrganizationAdmin()
  updateProfile(this: void): void {
    return undefined;
  }

  @RequireOrganizationOrConsoleModule('experts')
  directory(this: void): void {
    return undefined;
  }
}

@RequireConsoleModule('organizations')
class ConsoleController {
  list(this: void): void {
    return undefined;
  }

  @RequirePlatformAdmin()
  purge(this: void): void {
    return undefined;
  }
}

/** Grants are `type:id#permission@user`, as Permify would answer them. */
class FakePermissions implements PermissionChecker {
  readonly asked: string[] = [];
  outage: AuthzUnavailableError | null = null;

  constructor(private readonly grants: ReadonlySet<string>) {}

  check<Entity extends EntityType>(input: CheckInput<Entity>): Promise<boolean> {
    const key = `${input.entity.type}:${input.entity.id}#${input.permission}@${input.subject.id}`;
    this.asked.push(key);
    return this.outage === null
      ? Promise.resolve(this.grants.has(key))
      : Promise.reject(this.outage);
  }

  isPlatformAdmin(userId: string): Promise<boolean> {
    return this.check({
      entity: { type: 'platform', id: 'pintell' },
      permission: 'administer',
      subject: { type: 'user', id: userId },
    });
  }
}

class FakeStatuses extends OrganizationStatusLookup {
  constructor(private readonly state: OrganizationState | null) {
    super();
  }

  find(): Promise<OrganizationState | null> {
    return Promise.resolve(this.state);
  }
}

const member: Principal = {
  userId: 'user_1',
  sessionId: 'sess_1',
  organizationId: 'org_1',
  organizationRole: 'member',
};

function guardFor(grants: string[], state: OrganizationState | null = null) {
  const permissions = new FakePermissions(new Set(grants));
  const guard = new AuthorizationGuard(
    new Reflector(),
    new AccessPolicy(permissions, new FakeStatuses(state)),
  );
  const run = (
    controller: typeof ProductController | typeof ConsoleController,
    handler: Handler,
    principal: Principal | null,
  ) => guard.canActivate(httpContext({ principal }, controller, handler));
  return { permissions, run };
}

async function refusal(result: Promise<boolean>): Promise<string> {
  const error = await result.then(
    () => null,
    (caught: Error) => caught,
  );
  return error instanceof AppError ? `${error.status} ${error.code}` : String(error);
}

const product = ProductController.prototype;
const consoleScreens = ConsoleController.prototype;

describe('AuthorizationGuard', () => {
  it('lets undecorated routes through without asking Permify', async () => {
    const { run, permissions } = guardFor([]);
    await expect(run(ProductController, product.open, null)).resolves.toBe(true);
    expect(permissions.asked).toEqual([]);
  });

  it('requires a principal for any declared requirement', async () => {
    const { run } = guardFor([]);
    expect(await refusal(run(ProductController, product.tenders, null))).toBe(
      '401 not_authenticated',
    );
  });

  it('allows a member of a confirmed organization', async () => {
    const { run } = guardFor(['organization:org_1#use_product@user_1']);
    await expect(run(ProductController, product.tenders, member)).resolves.toBe(true);
  });

  it('asks for an active organization first', async () => {
    const { run } = guardFor([]);
    const noOrganization = { ...member, organizationId: null, organizationRole: null };
    expect(await refusal(run(ProductController, product.tenders, noOrganization))).toBe(
      '403 organization_required',
    );
  });

  it.each([
    [{ status: 'pending', deleted: false }, '403 organization_pending'],
    [{ status: 'rejected', deleted: false }, '403 organization_rejected'],
    [{ status: 'confirmed', deleted: true }, '403 organization_required'],
    [{ status: 'confirmed', deleted: false }, '403 permission_denied'],
    [null, '403 organization_pending'],
  ] as const)('explains a refused product check (%o → %s)', async (state, expected) => {
    const { run } = guardFor([], state);
    expect(await refusal(run(ProductController, product.tenders, member))).toBe(expected);
  });

  it('only requires membership where unconfirmed organizations are allowed', async () => {
    const { run, permissions } = guardFor(['organization:org_1#view@user_1'], {
      status: 'pending',
      deleted: false,
    });
    await expect(run(ProductController, product.profile, member)).resolves.toBe(true);
    expect(permissions.asked).toEqual(['organization:org_1#view@user_1']);
  });

  it('requires organization#manage for admin routes', async () => {
    const { run } = guardFor(['organization:org_1#use_product@user_1'], {
      status: 'confirmed',
      deleted: false,
    });
    expect(await refusal(run(ProductController, product.updateProfile, member))).toBe(
      '403 permission_denied',
    );
    const admin = guardFor(['organization:org_1#manage@user_1']);
    await expect(admin.run(ProductController, product.updateProfile, member)).resolves.toBe(true);
  });

  it('combines controller and handler requirements', async () => {
    const operator = guardFor(['console_module:organizations#open@user_1']);
    await expect(operator.run(ConsoleController, consoleScreens.list, member)).resolves.toBe(true);
    expect(await refusal(operator.run(ConsoleController, consoleScreens.purge, member))).toBe(
      '403 platform_admin_required',
    );
    const stranger = guardFor([]);
    expect(await refusal(stranger.run(ConsoleController, consoleScreens.list, member))).toBe(
      '403 module_required',
    );
  });

  describe('organization or console module (any-of)', () => {
    const operator = { ...member, organizationId: null, organizationRole: null };

    it('lets a confirmed member through on the organization rule', async () => {
      const { run } = guardFor(['organization:org_1#use_product@user_1']);
      await expect(run(ProductController, product.directory, member)).resolves.toBe(true);
    });

    it('lets an operator with the module through without an organization', async () => {
      const { run } = guardFor(['console_module:experts#open@user_1']);
      await expect(run(ProductController, product.directory, operator)).resolves.toBe(true);
    });

    it('reports the organization refusal when neither rule passes', async () => {
      const { run } = guardFor([], { status: 'pending', deleted: false });
      expect(await refusal(run(ProductController, product.directory, member))).toBe(
        '403 organization_pending',
      );
    });

    it('never turns a Permify outage into access', async () => {
      const { run, permissions } = guardFor(['console_module:experts#open@user_1']);
      permissions.outage = new AuthzUnavailableError('check', 'unavailable', 14, {
        cause: new Error('connection refused'),
      });
      const error = await run(ProductController, product.directory, operator).then(
        () => null,
        (caught: Error) => caught,
      );
      expect(error).toBeInstanceOf(AuthzUnavailableError);
    });
  });

  it('fails closed when Permify cannot answer', async () => {
    const { run, permissions } = guardFor(['organization:org_1#use_product@user_1']);
    permissions.outage = new AuthzUnavailableError('check', 'unavailable', 14, {
      cause: new Error('connection refused'),
    });
    const error = await run(ProductController, product.tenders, member).then(
      () => null,
      (caught: Error) => caught,
    );
    expect(error).toBeInstanceOf(AuthzUnavailableError);
  });
});
