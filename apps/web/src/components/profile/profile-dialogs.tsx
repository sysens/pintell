'use client';

import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@pintell/ui';
import { useTranslations } from 'next-intl';

/** Before the first save: what is stored, for whom, and who may read it. */
export function ConsentDialog({
  open,
  expert,
  onOpenChange,
  onAccept,
}: {
  open: boolean;
  expert: boolean;
  onOpenChange: (open: boolean) => void;
  onAccept: () => void;
}) {
  const t = useTranslations('webProfile');
  const common = useTranslations('common');
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={common('action.close')}>
        <DialogHeader>
          <DialogTitle>{t('consent.title')}</DialogTitle>
          <DialogDescription>
            {expert ? t('expert.consentBody') : t('consent.body')}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">{common('action.cancel')}</Button>
          </DialogClose>
          <Button onClick={onAccept}>{t('consent.accept')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Leaving the page with unsaved changes: stay, or leave and lose them. */
export function LeaveDialog({
  open,
  onStay,
  onLeave,
}: {
  open: boolean;
  onStay: () => void;
  onLeave: () => void;
}) {
  const t = useTranslations('webProfile.guard');
  const common = useTranslations('common');
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          onStay();
        }
      }}
    >
      <DialogContent closeLabel={common('action.close')}>
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('body')}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onStay}>
            {t('stay')}
          </Button>
          <Button variant="destructive" onClick={onLeave}>
            {t('leave')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
