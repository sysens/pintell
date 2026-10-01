'use client';

import type { TenderFacetsParams } from '@pintell/api-client';
import { ALERT_FREQUENCIES, type AlertFrequency } from '@pintell/contracts';
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Input,
  Label,
  toast,
} from '@pintell/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { BellPlusIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState, type SyntheticEvent } from 'react';

import { NativeSelect } from '@/components/market/native-select';
import { alertKeys } from '@/lib/alerts/queries';
import { useApiClient, useApiErrorMessage } from '@/lib/api/browser';

/** "Save this search" on the tender list: the current filters, a name and how often to be told of new matches. */
export function SaveSearchButton({
  filters,
  suggestedName,
}: {
  filters: TenderFacetsParams;
  suggestedName: string;
}) {
  const t = useTranslations('webAlerts.save');
  const enums = useTranslations('enums.alertFrequency');
  const common = useTranslations('common.action');
  const describe = useApiErrorMessage();
  const api = useApiClient();
  const queryClient = useQueryClient();
  const ids = useId();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(suggestedName);
  const [frequency, setFrequency] = useState<AlertFrequency>('daily');
  const create = useMutation({
    mutationFn: () => api.savedSearches.create({ name: name.trim(), filters, frequency }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: alertKeys.savedSearches });
      setOpen(false);
      toast.success(t('saved'));
    },
  });

  function submit(event: SyntheticEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (name.trim() !== '') {
      create.mutate();
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <BellPlusIcon aria-hidden="true" />
          {t('open')}
        </Button>
      </DialogTrigger>
      <DialogContent closeLabel={common('close')}>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{t('title')}</DialogTitle>
            <DialogDescription>{t('description')}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${ids}-name`}>{t('name')}</Label>
            <Input
              id={`${ids}-name`}
              value={name}
              maxLength={120}
              required
              onChange={(event) => {
                setName(event.target.value);
              }}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${ids}-frequency`}>{t('frequency')}</Label>
            <NativeSelect
              wrapperClassName="w-full"
              id={`${ids}-frequency`}
              value={frequency}
              onChange={(event) => {
                setFrequency(
                  ALERT_FREQUENCIES.find((value) => value === event.target.value) ?? 'daily',
                );
              }}
            >
              {ALERT_FREQUENCIES.map((value) => (
                <option key={value} value={value}>
                  {enums(value)}
                </option>
              ))}
            </NativeSelect>
          </div>
          {create.error === null ? null : (
            <p role="alert" className="text-destructive-foreground text-sm">
              {describe(create.error)}
            </p>
          )}
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">{common('cancel')}</Button>
            </DialogClose>
            <Button type="submit" disabled={create.isPending || name.trim() === ''}>
              {t('submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
