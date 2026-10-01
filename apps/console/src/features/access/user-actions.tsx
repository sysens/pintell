'use client';

import type { ConsoleUser } from '@pintell/contracts';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@pintell/ui';
import { EllipsisVerticalIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { ConfirmDialog } from '@/components/feedback/confirm-dialog';

import { displayName } from './access-labels';
import { useUserAdmin } from './use-access-mutations';
import { availableActions, DESTRUCTIVE_ACTIONS, type UserAdminAction } from './user-admin-actions';

function ConfirmUserAction({
  user,
  action,
  onClose,
}: {
  user: ConsoleUser;
  action: UserAdminAction;
  onClose: () => void;
}) {
  const t = useTranslations('consoleAccess.admin');
  const tCommon = useTranslations();
  const mutation = useUserAdmin(action);
  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      title={t(`${action}.title`, { name: displayName(user) })}
      description={t(`${action}.body`)}
      confirmLabel={t(`${action}.confirm`)}
      cancelLabel={tCommon('common.action.cancel')}
      pendingLabel={tCommon('consoleLayout.confirm.working')}
      pending={mutation.isPending}
      destructive={DESTRUCTIVE_ACTIONS.has(action)}
      onConfirm={() => {
        mutation.mutate(user, { onSuccess: onClose });
      }}
    />
  );
}

/**
 * The per-person menu of the console users list (super-admins only): make or stop being a
 * super-admin, deactivate or reactivate the account. Each asks first; the operator's own
 * account and the last super-admin are never offered what would lock the console.
 */
export function UserActions({
  user,
  operatorId,
  superAdmins,
}: {
  user: ConsoleUser;
  operatorId: string;
  superAdmins: number | null;
}) {
  const t = useTranslations('consoleAccess.admin');
  const [action, setAction] = useState<UserAdminAction | null>(null);
  const actions = availableActions(user, operatorId, superAdmins);
  if (actions.length === 0) {
    return null;
  }
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t('menu', { name: displayName(user) })}
          >
            <EllipsisVerticalIcon aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {actions.map((item) => (
            <DropdownMenuItem
              key={item}
              className={DESTRUCTIVE_ACTIONS.has(item) ? 'text-destructive' : undefined}
              onSelect={() => {
                setAction(item);
              }}
            >
              {t(`${item}.label`)}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {action === null ? null : (
        <ConfirmUserAction
          user={user}
          action={action}
          onClose={() => {
            setAction(null);
          }}
        />
      )}
    </>
  );
}
