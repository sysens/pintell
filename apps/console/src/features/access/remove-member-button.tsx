'use client';

import type { ConsoleRole, ConsoleUser } from '@pintell/contracts';
import { Button } from '@pintell/ui';
import { UserMinusIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { displayName } from './access-labels';
import { AccessConfirmDialog } from './self-access';
import { selfImpact, type OperatorRoles } from './self-impact';
import type { AccessMutation } from './use-access-mutations';

/** Takes one person out of a role, after a confirmation that warns when it is the operator. */
export function RemoveMemberButton({
  role,
  member,
  operator,
  roles,
  mutation,
}: {
  role: ConsoleRole;
  member: ConsoleUser;
  operator: OperatorRoles;
  roles: readonly ConsoleRole[];
  mutation: AccessMutation<ConsoleUser>;
}) {
  const t = useTranslations('consoleAccess.detail');
  const [open, setOpen] = useState(false);
  const name = displayName(member);
  const impact = selfImpact(operator, roles, {
    kind: 'removeMember',
    roleId: role.id,
    userId: member.id,
  });
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="text-destructive"
        aria-label={t('removeLabel', { name })}
        onClick={() => {
          mutation.reset();
          setOpen(true);
        }}
      >
        <UserMinusIcon aria-hidden="true" />
        {t('remove')}
      </Button>
      <AccessConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={t('removeTitle', { name, role: role.name })}
        description={t('removeBody')}
        confirmLabel={t('remove')}
        impact={impact}
        pending={mutation.isPending}
        error={mutation.error}
        onConfirm={() => {
          mutation.mutate(member, {
            onSuccess: () => {
              setOpen(false);
            },
          });
        }}
      />
    </>
  );
}
