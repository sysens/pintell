'use client';

import type { CreateConsoleRoleInput, UpdateConsoleRoleInput } from '@pintell/api-client';
import type { ConsoleRole, ConsoleUser } from '@pintell/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useCallback } from 'react';

import { useFeedback } from '@/components/feedback/use-feedback';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';

import { displayName } from './access-labels';
import type { UserAdminAction } from './user-admin-actions';

/**
 * The slice of a mutation the access dialogs drive. `useMutation()` results satisfy it;
 * tests pass a stub. `error` feeds the inline refusal, `reset` clears it on reopening.
 */
export interface AccessMutation<TVariables> {
  mutate: (variables: TVariables, options?: { onSuccess?: () => void }) => void;
  reset: () => void;
  isPending: boolean;
  error: Error | null;
}

/** Which roles to add and remove for one person ("Manage roles"). */
export interface RoleDiff {
  readonly add: readonly string[];
  readonly remove: readonly string[];
}

/**
 * Roles carry member counts and users carry roles and effective modules, so every access
 * change refreshes both. None of these mutations is optimistic: access changes show the
 * server's answer, never a guess.
 */
function useRefreshAccess(): () => Promise<void> {
  const queryClient = useQueryClient();
  return useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.roles }),
      queryClient.invalidateQueries({ queryKey: queryKeys.users.all }),
    ]);
  }, [queryClient]);
}

/** A new role, or the changed fields of an existing one. */
export type RoleSave =
  | { readonly kind: 'create'; readonly body: CreateConsoleRoleInput }
  | { readonly kind: 'update'; readonly id: string; readonly body: UpdateConsoleRoleInput };

export function useSaveRole() {
  const api = useApi();
  const t = useTranslations('consoleAccess.form');
  const refresh = useRefreshAccess();
  const { failed, succeeded } = useFeedback();
  return useMutation({
    mutationFn: (save: RoleSave) =>
      save.kind === 'create'
        ? api.console.roles.create(save.body)
        : api.console.roles.update(save.id, save.body),
    onSuccess: (role, save) => {
      void refresh();
      succeeded(t(save.kind === 'create' ? 'created' : 'saved', { name: role.name }));
    },
    onError: failed,
  });
}

export function useDeleteRole(role: ConsoleRole) {
  const api = useApi();
  const t = useTranslations('consoleAccess.roles');
  const refresh = useRefreshAccess();
  const { failed, succeeded } = useFeedback();
  return useMutation({
    mutationFn: () => api.console.roles.remove(role.id),
    onSuccess: () => {
      void refresh();
      succeeded(t('deleted', { name: role.name }));
    },
    onError: failed,
  });
}

export function useAddMember(role: ConsoleRole) {
  const api = useApi();
  const t = useTranslations('consoleAccess.detail');
  const refresh = useRefreshAccess();
  const { failed, succeeded } = useFeedback();
  return useMutation({
    mutationFn: (user: ConsoleUser) => api.console.roles.addMember(role.id, user.id),
    onSuccess: (_role, user) => {
      void refresh();
      succeeded(t('added', { name: displayName(user), role: role.name }));
    },
    onError: failed,
  });
}

export function useRemoveMember(role: ConsoleRole) {
  const api = useApi();
  const t = useTranslations('consoleAccess.detail');
  const refresh = useRefreshAccess();
  const { failed, succeeded } = useFeedback();
  return useMutation({
    mutationFn: (user: ConsoleUser) => api.console.roles.removeMember(role.id, user.id),
    onSuccess: (_result, user) => {
      void refresh();
      succeeded(t('removed', { name: displayName(user), role: role.name }));
    },
    onError: failed,
  });
}

/**
 * Applies a person's new role set as single-role calls. Additions go first, so a
 * person moved from one role to another never passes through "no access"; the calls
 * run one at a time, and after a failure the lists are refreshed to show what was
 * applied before it.
 */
export function useSetUserRoles(user: ConsoleUser) {
  const api = useApi();
  const t = useTranslations('consoleAccess.manage');
  const refresh = useRefreshAccess();
  const { failed, succeeded } = useFeedback();
  return useMutation({
    mutationFn: async (diff: RoleDiff) => {
      for (const roleId of diff.add) {
        await api.console.roles.addMember(roleId, user.id);
      }
      for (const roleId of diff.remove) {
        await api.console.roles.removeMember(roleId, user.id);
      }
    },
    onSuccess: () => {
      succeeded(t('saved', { name: displayName(user) }));
    },
    onError: failed,
    onSettled: refresh,
  });
}

/**
 * One of the user administration actions. The server's answer (the person afterwards) is
 * not trusted to be the whole story: roles may have ended too, so every access list refreshes.
 */
export function useUserAdmin(action: UserAdminAction) {
  const api = useApi();
  const t = useTranslations('consoleAccess.admin');
  const refresh = useRefreshAccess();
  const { failed, succeeded } = useFeedback();
  return useMutation({
    mutationFn: (user: ConsoleUser) => api.console.users[action](user.id),
    onSuccess: (_updated, user) => {
      void refresh();
      succeeded(t(`${action}.done`, { name: displayName(user) }));
    },
    onError: failed,
  });
}
