'use client';

import type { ConsoleUser } from '@pintell/contracts';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@pintell/ui';
import { ShieldPlusIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { ConfirmDialog } from '@/components/feedback/confirm-dialog';

import { displayName } from './access-labels';
import { PersonSearch } from './person-search';
import { useUserAdmin } from './use-access-mutations';

/**
 * "Add super-admin": find the person (anyone who signed up, operator or not), then confirm.
 * A super-admin opens every section and manages access, so the step is explicit.
 */
export function AddSuperAdminButton({ operatorId }: { operatorId: string }) {
  const t = useTranslations('consoleAccess.admin');
  const tCommon = useTranslations();
  const [searching, setSearching] = useState(false);
  const [chosen, setChosen] = useState<ConsoleUser | null>(null);
  const grant = useUserAdmin('grantSuperAdmin');
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          setSearching(true);
        }}
      >
        <ShieldPlusIcon aria-hidden="true" />
        {t('add.button')}
      </Button>
      <Dialog open={searching} onOpenChange={setSearching}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t('add.title')}</DialogTitle>
            <DialogDescription>{t('add.description')}</DialogDescription>
          </DialogHeader>
          <PersonSearch
            operatorId={operatorId}
            hide={(user) => user.isSuperAdmin || user.deactivatedAt !== null}
            emptyLabel={t('add.empty')}
            pending={false}
            pendingLabel={tCommon('consoleLayout.confirm.working')}
            onPick={(user) => {
              setSearching(false);
              setChosen(user);
            }}
          />
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={chosen !== null}
        onOpenChange={(open) => {
          if (!open) {
            setChosen(null);
          }
        }}
        title={t('grantSuperAdmin.title', { name: chosen === null ? '' : displayName(chosen) })}
        description={t('grantSuperAdmin.body')}
        confirmLabel={t('grantSuperAdmin.confirm')}
        cancelLabel={tCommon('common.action.cancel')}
        pendingLabel={tCommon('consoleLayout.confirm.working')}
        pending={grant.isPending}
        onConfirm={() => {
          if (chosen !== null) {
            grant.mutate(chosen, {
              onSuccess: () => {
                setChosen(null);
              },
            });
          }
        }}
      />
    </>
  );
}
