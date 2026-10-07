'use client';

import type { Partner } from '@pintell/contracts';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  toast,
} from '@pintell/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';

import { useApiClient, useApiErrorMessage } from '@/lib/api/browser';
import { organizationKeys } from '@/lib/profile/queries';

/** Deleting a partner asks first: what was entered about it cannot be brought back. */
export function RemovePartnerDialog({
  partner,
  onClose,
}: {
  partner: Partner;
  onClose: () => void;
}) {
  const t = useTranslations('webProfile.partners');
  const common = useTranslations('common');
  const describe = useApiErrorMessage();
  const api = useApiClient();
  const queryClient = useQueryClient();
  const remove = useMutation({
    mutationFn: () => api.organization.partners.remove(partner.id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: organizationKeys.partners });
      toast.success(t('removed'));
      onClose();
    },
  });
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <DialogContent closeLabel={common('action.close')}>
        <DialogHeader>
          <DialogTitle>{t('removeTitle', { name: partner.name })}</DialogTitle>
          <DialogDescription>{t('removeBody')}</DialogDescription>
        </DialogHeader>
        {remove.error === null ? null : (
          <p role="alert" className="text-destructive-foreground text-sm">
            {describe(remove.error)}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={remove.isPending}>
            {common('action.cancel')}
          </Button>
          <Button
            variant="destructive"
            disabled={remove.isPending}
            onClick={() => {
              remove.mutate();
            }}
          >
            {remove.isPending ? common('state.processing') : t('removeConfirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
