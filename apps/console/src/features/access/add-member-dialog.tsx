'use client';

import type { ConsoleRole } from '@pintell/contracts';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@pintell/ui';
import { UserPlusIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { PersonSearch } from './person-search';
import { useAddMember } from './use-access-mutations';

/** "Add member" and its search dialog; the dialog closes once the person holds the role. */
export function AddMemberButton({ role, operatorId }: { role: ConsoleRole; operatorId: string }) {
  const t = useTranslations('consoleAccess');
  const [open, setOpen] = useState(false);
  const add = useAddMember(role);
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          setOpen(true);
        }}
      >
        <UserPlusIcon aria-hidden="true" />
        {t('detail.addMember')}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t('add.title', { role: role.name })}</DialogTitle>
            <DialogDescription>{t('add.description')}</DialogDescription>
          </DialogHeader>
          <PersonSearch
            operatorId={operatorId}
            // People who already hold the role, and deactivated accounts, cannot be added.
            hide={(user) =>
              user.deactivatedAt !== null || user.roles.some((held) => held.id === role.id)
            }
            emptyLabel={t('add.empty')}
            pending={add.isPending}
            pendingLabel={t('add.adding')}
            onPick={(user) => {
              add.mutate(user, {
                onSuccess: () => {
                  setOpen(false);
                },
              });
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
