'use client';

import type { ConsoleRole } from '@pintell/contracts';
import { Button, type ButtonVariant } from '@pintell/ui';
import { Trash2Icon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { AccessConfirmDialog } from './self-access';
import { selfImpact, type OperatorRoles } from './self-impact';
import { useDeleteRole } from './use-access-mutations';

/** Deletes a role after a confirmation naming how many people hold it. */
export function DeleteRoleButton({
  role,
  operator,
  roles,
  onDeleted,
  variant = 'ghost',
}: {
  role: ConsoleRole;
  operator: OperatorRoles;
  roles: readonly ConsoleRole[];
  /** Runs after the role is gone (the detail page leaves for the list). */
  onDeleted?: () => void;
  variant?: ButtonVariant;
}) {
  const t = useTranslations('consoleAccess.roles');
  const [open, setOpen] = useState(false);
  const remove = useDeleteRole(role);
  const impact = selfImpact(operator, roles, { kind: 'deleteRole', roleId: role.id });
  return (
    <>
      <Button
        variant={variant}
        size="sm"
        className="text-destructive"
        aria-label={t('deleteLabel', { name: role.name })}
        onClick={() => {
          remove.reset();
          setOpen(true);
        }}
      >
        <Trash2Icon aria-hidden="true" />
        {t('delete')}
      </Button>
      <AccessConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={t('deleteTitle', { name: role.name })}
        description={
          role.memberCount === 0
            ? t('deleteBodyEmpty')
            : t('deleteBody', { count: role.memberCount })
        }
        confirmLabel={t('delete')}
        impact={impact}
        pending={remove.isPending}
        error={remove.error}
        onConfirm={() => {
          remove.mutate(undefined, {
            onSuccess: () => {
              setOpen(false);
              onDeleted?.();
            },
          });
        }}
      />
    </>
  );
}
