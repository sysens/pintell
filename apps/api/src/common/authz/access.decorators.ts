import { Reflector } from '@nestjs/core';
import type { ConsoleModule } from '@pintell/contracts';

/** One concrete authorization rule. */
export type SingleAccessRequirement =
  | { readonly kind: 'organization'; readonly allowUnconfirmed: boolean }
  | { readonly kind: 'organization-admin' }
  | { readonly kind: 'console-module'; readonly module: ConsoleModule }
  | { readonly kind: 'platform-admin' };

/**
 * One authorization rule a route declares; all declared rules must pass. `any-of`
 * passes when one of its options does (a product read the console also needs).
 */
export type AccessRequirement =
  | SingleAccessRequirement
  | { readonly kind: 'any-of'; readonly options: readonly SingleAccessRequirement[] };

/**
 * Stored as a list so class- and method-level decorators combine (the guard reads
 * them with `getAllAndMerge`): `@RequireConsoleModule('organizations')` on a
 * controller plus `@RequirePlatformAdmin()` on one of its handlers requires both.
 */
export const AccessRequirements = Reflector.createDecorator<readonly AccessRequirement[]>();

/**
 * The session's active organization is confirmed and the caller belongs to it
 * (`organization#use_product`). Refusals say why, so the client can route:
 * `organization_required` (none selected), `organization_pending` (waiting room),
 * `organization_rejected`, or `permission_denied`.
 *
 * `allowUnconfirmed: true` only requires membership (`organization#view`), for the
 * few screens a pending organization may use (its own profile).
 */
export const RequireOrganization = (
  options: { readonly allowUnconfirmed?: boolean } = {},
): MethodDecorator & ClassDecorator =>
  AccessRequirements([
    { kind: 'organization', allowUnconfirmed: options.allowUnconfirmed ?? false },
  ]);

/** The caller administers the active organization (`organization#manage`). */
export const RequireOrganizationAdmin = (): MethodDecorator & ClassDecorator =>
  AccessRequirements([{ kind: 'organization-admin' }]);

/** The caller may open this console screen (`console_module#open`); 403 `module_required`. */
export const RequireConsoleModule = (module: ConsoleModule): MethodDecorator & ClassDecorator =>
  AccessRequirements([{ kind: 'console-module', module }]);

/** Platform super-admin (`platform#administer`); 403 `platform_admin_required`. */
export const RequirePlatformAdmin = (): MethodDecorator & ClassDecorator =>
  AccessRequirements([{ kind: 'platform-admin' }]);

/**
 * A member of a confirmed organization, or an operator holding one of `modules`
 * — for product reads the console also renders (expert facets, document files).
 * When neither passes, the organization refusal is reported, so a vendor still
 * gets the routing code (`organization_pending`, …) it expects.
 */
export const RequireOrganizationOrConsoleModule = (
  ...modules: readonly ConsoleModule[]
): MethodDecorator & ClassDecorator =>
  AccessRequirements([
    {
      kind: 'any-of',
      options: [
        { kind: 'organization', allowUnconfirmed: false },
        ...modules.map((module) => ({ kind: 'console-module', module }) as const),
      ],
    },
  ]);
