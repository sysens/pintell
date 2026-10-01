import {
  CONSOLE_MODULES,
  createConsoleRoleBodySchema,
  updateConsoleRoleBodySchema,
  type ConsoleModule,
  type ConsoleRole,
  type CreateConsoleRoleBody,
  type UpdateConsoleRoleBody,
} from '@pintell/contracts';
import type { z } from 'zod';

/** What the role dialog edits: raw text as typed, modules as ticked. */
export interface RoleDraft {
  readonly name: string;
  readonly description: string;
  readonly modules: readonly ConsoleModule[];
}

export type RoleDraftResult =
  | { readonly kind: 'create'; readonly body: CreateConsoleRoleBody }
  | { readonly kind: 'update'; readonly body: UpdateConsoleRoleBody }
  | { readonly kind: 'unchanged' }
  | { readonly kind: 'invalid'; readonly name: boolean; readonly description: boolean };

export function draftFromRole(role: ConsoleRole | null): RoleDraft {
  return {
    name: role?.name ?? '',
    description: role?.description ?? '',
    modules: role?.modules ?? [],
  };
}

/** Modules in contract order, so the request and the comparison do not depend on click order. */
export function orderModules(modules: Iterable<ConsoleModule>): ConsoleModule[] {
  const chosen = new Set(modules);
  return CONSOLE_MODULES.filter((module) => chosen.has(module));
}

/** An empty description is "no description" (null), as the contract stores it. */
function descriptionOf(text: string): string | null {
  const trimmed = text.trim();
  return trimmed === '' ? null : trimmed;
}

function sameModules(a: readonly ConsoleModule[], b: readonly ConsoleModule[]): boolean {
  const left = orderModules(a);
  const right = orderModules(b);
  return left.length === right.length && left.every((module, index) => module === right[index]);
}

function invalid(error: z.ZodError): RoleDraftResult {
  const fields = new Set(error.issues.map((issue) => issue.path[0]));
  return { kind: 'invalid', name: fields.has('name'), description: fields.has('description') };
}

/**
 * The request the draft stands for, validated with the contract's schemas: the full body
 * for a new role, and for an existing one only the fields that differ from it.
 */
export function roleDraftResult(draft: RoleDraft, role: ConsoleRole | null): RoleDraftResult {
  const description = descriptionOf(draft.description);
  const modules = orderModules(draft.modules);
  if (role === null) {
    const parsed = createConsoleRoleBodySchema.safeParse({
      name: draft.name,
      description,
      modules,
    });
    return parsed.success ? { kind: 'create', body: parsed.data } : invalid(parsed.error);
  }
  const patch = {
    name: draft.name.trim() === role.name ? undefined : draft.name,
    description: description === role.description ? undefined : description,
    modules: sameModules(modules, role.modules) ? undefined : modules,
  };
  if (Object.values(patch).every((value) => value === undefined)) {
    return { kind: 'unchanged' };
  }
  const parsed = updateConsoleRoleBodySchema.safeParse(patch);
  return parsed.success ? { kind: 'update', body: parsed.data } : invalid(parsed.error);
}
