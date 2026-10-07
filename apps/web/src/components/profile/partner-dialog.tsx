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
  Form,
  toast,
  useZodForm,
} from '@pintell/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';

import { useApiClient, useApiErrorMessage } from '@/lib/api/browser';
import type { CountryOption } from '@/lib/i18n/countries';
import {
  partnerFormSchema,
  type PartnerFormValues,
  toPartnerFormValues,
  toPartnerInput,
} from '@/lib/profile/partner-form';
import { organizationKeys } from '@/lib/profile/queries';
import { type SaveIssue, saveIssues } from '@/lib/profile/save-issues';

import { PARTNER_ANCHOR_PREFIX, PartnerFields } from './partner-fields';
import { SaveIssuesList } from './save-issues-list';

export interface PartnerDialogProps {
  /** The partner to edit or read; null adds a new one. */
  partner: Partner | null;
  /** Administrators edit; members read the same form, disabled. */
  canEdit: boolean;
  countries: readonly CountryOption[];
  currentYear: number;
  onClose: () => void;
}

/**
 * Adds, edits or shows one JV partner. Mounted only while open, so every
 * opening starts from the stored partner. A refused save marks each field
 * the API names, as the profile does, and opens every section so none of
 * them is hidden.
 */
export function PartnerDialog({
  partner,
  canEdit,
  countries,
  currentYear,
  onClose,
}: PartnerDialogProps) {
  const t = useTranslations('webProfile.partners');
  const common = useTranslations('common');
  const describe = useApiErrorMessage();
  const api = useApiClient();
  const queryClient = useQueryClient();
  const [issues, setIssues] = useState<readonly SaveIssue[]>([]);
  const [expanded, setExpanded] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const schema = useMemo(() => partnerFormSchema(currentYear), [currentYear]);
  const form = useZodForm(schema, {
    defaultValues: toPartnerFormValues(partner),
    mode: 'onBlur',
  });
  const save = useMutation({
    mutationFn: (values: PartnerFormValues) => {
      const body = toPartnerInput(values, partner);
      return partner === null
        ? api.organization.partners.create(body)
        : api.organization.partners.update(partner.id, body);
    },
    onMutate: () => {
      setIssues([]);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: organizationKeys.partners });
      toast.success(t('saved'));
      onClose();
    },
    onError: (error) => {
      const refused = saveIssues(error);
      for (const issue of refused) {
        form.setError(issue.path, { type: 'server', message: issue.code });
      }
      setIssues(refused);
      if (refused.length > 0) {
        setExpanded(true);
      }
    },
  });

  const submit = form.handleSubmit(
    (values) => {
      setInvalid(false);
      save.mutate(values);
    },
    () => {
      setInvalid(true);
      setExpanded(true);
    },
  );

  const disabled = !canEdit || save.isPending;
  const title =
    partner === null
      ? t('form.addTitle')
      : canEdit
        ? t('edit', { name: partner.name })
        : partner.name;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto sm:max-w-4xl"
        closeLabel={common('action.close')}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{t('form.lead')}</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            onSubmit={(event) => void submit(event)}
            className="flex min-w-0 flex-col gap-5"
            noValidate
          >
            <PartnerFields countries={countries} disabled={disabled} expanded={expanded} />
            {canEdit ? (
              <DialogFooter className="bg-background sticky bottom-0 flex-wrap items-center gap-2 border-t pt-3">
                {issues.length > 0 ? (
                  <SaveIssuesList
                    issues={issues}
                    accountType="company"
                    anchorPrefix={PARTNER_ANCHOR_PREFIX}
                    title={t('form.saveIssues')}
                  />
                ) : save.error !== null ? (
                  <p role="alert" className="text-destructive-foreground w-full text-sm">
                    {describe(save.error)}
                  </p>
                ) : invalid ? (
                  <p role="alert" className="text-destructive-foreground w-full text-sm">
                    {t('form.invalid')}
                  </p>
                ) : null}
                <Button variant="outline" className="max-sm:h-11" onClick={onClose}>
                  {common('action.cancel')}
                </Button>
                <Button type="submit" className="max-sm:h-11" disabled={save.isPending}>
                  {save.isPending ? common('state.saving') : t('form.save')}
                </Button>
              </DialogFooter>
            ) : null}
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
