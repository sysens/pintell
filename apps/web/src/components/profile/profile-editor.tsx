'use client';

import { type AccountType, profileCollectionsFor, type VendorProfile } from '@pintell/contracts';
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Form,
  toast,
  useZodForm,
} from '@pintell/ui';
import { useMutation } from '@tanstack/react-query';
import { CircleCheckIcon, InfoIcon, UndoIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';

import { useRouter } from '@/i18n/navigation';
import { useApiClient, useApiErrorMessage } from '@/lib/api/browser';
import type { CountryOption } from '@/lib/i18n/countries';
import {
  profileFormSchema,
  toFormValues,
  toProfileInput,
  type ProfileFormValues,
} from '@/lib/profile/form';
import { useUnsavedGuard } from '@/lib/profile/use-unsaved-guard';

import { CollectionEditor } from './collection-editor';
import { ProfileBasics } from './profile-basics';
import { ProfileNav } from './profile-nav';
import { ProfileScalars } from './profile-scalars';

export interface ProfileEditorProps {
  profile: VendorProfile;
  /** A company edits its company profile; an expert, their expert profile. */
  accountType: AccountType;
  /** Organization admins edit; members read. */
  canEdit: boolean;
  countries: readonly CountryOption[];
  currentYear: number;
}

/**
 * Legacy L-61: what the account declares about itself, with the fields its
 * type asks for (a company's or an expert's). An empty field
 * is a question, not a "no": nothing is required beyond name and kind, and a
 * partly filled profile yields "not established yet" verdicts, never failures.
 */
export function ProfileEditor({
  profile,
  accountType,
  canEdit,
  countries,
  currentYear,
}: ProfileEditorProps) {
  const t = useTranslations('webProfile');
  const common = useTranslations('common');
  const describe = useApiErrorMessage();
  const api = useApiClient();
  const router = useRouter();
  const [stored, setStored] = useState(profile);
  const [consentOpen, setConsentOpen] = useState(false);
  const schema = useMemo(
    () => profileFormSchema(currentYear, accountType),
    [currentYear, accountType],
  );
  const form = useZodForm(schema, {
    defaultValues: toFormValues(profile, accountType),
    mode: 'onBlur',
  });
  const guard = useUnsavedGuard(canEdit && form.formState.isDirty);
  const save = useMutation({
    mutationFn: (values: ProfileFormValues) =>
      api.organization.updateProfile(toProfileInput(values, stored, accountType)),
    onSuccess: (saved) => {
      setStored(saved);
      form.reset(toFormValues(saved, accountType));
      toast.success(t('saved'));
    },
  });

  const submit = form.handleSubmit((values) => {
    if (stored.updatedAt === null && !consentOpen) {
      setConsentOpen(true);
      return;
    }
    setConsentOpen(false);
    save.mutate(values);
  });

  const disabled = !canEdit || save.isPending;
  const dirty = form.formState.isDirty;
  return (
    <Form {...form}>
      <div className="grid items-start gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <aside className="hidden lg:sticky lg:top-20 lg:block">
          <ProfileNav accountType={accountType} />
        </aside>
        <form
          onSubmit={(event) => void submit(event)}
          className="@container flex min-w-0 flex-col gap-5"
          noValidate
        >
          {canEdit ? null : (
            <p
              role="status"
              className="bg-muted/50 text-foreground flex items-start gap-2 rounded-lg border px-4 py-3 text-sm"
            >
              <InfoIcon
                aria-hidden="true"
                className="text-muted-foreground mt-0.5 size-4 shrink-0"
              />
              {t('readOnly')}
            </p>
          )}
          <ProfileBasics accountType={accountType} countries={countries} disabled={disabled} />
          <ProfileScalars accountType={accountType} disabled={disabled} />
          {profileCollectionsFor(accountType).map((spec) => (
            <CollectionEditor
              key={spec.entity}
              spec={spec}
              accountType={accountType}
              disabled={disabled}
            />
          ))}
          {canEdit ? (
            <div className="bg-background/95 supports-[backdrop-filter]:bg-background/80 sticky bottom-3 z-10 flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3 backdrop-blur">
              <span
                role="status"
                className="text-muted-foreground flex min-w-0 flex-1 items-center gap-2 text-sm"
              >
                {dirty ? (
                  <>
                    <span aria-hidden="true" className="bg-warning size-2 shrink-0 rounded-full" />
                    {t('unsaved')}
                  </>
                ) : (
                  <>
                    <CircleCheckIcon aria-hidden="true" className="size-4 shrink-0" />
                    {t('allSaved')}
                  </>
                )}
              </span>
              {save.error === null ? null : (
                <p
                  role="alert"
                  className="text-destructive-foreground w-full text-sm sm:order-first"
                >
                  {describe(save.error)}
                </p>
              )}
              {dirty ? (
                <Button
                  variant="ghost"
                  className="max-sm:h-11"
                  disabled={save.isPending}
                  onClick={() => {
                    form.reset(toFormValues(stored, accountType));
                  }}
                >
                  <UndoIcon aria-hidden="true" />
                  {t('discard')}
                </Button>
              ) : null}
              <Button type="submit" className="max-sm:h-11" disabled={save.isPending || !dirty}>
                {save.isPending ? common('state.saving') : common('action.save')}
              </Button>
            </div>
          ) : null}
        </form>
      </div>
      <Dialog open={consentOpen} onOpenChange={setConsentOpen}>
        <DialogContent closeLabel={common('action.close')}>
          <DialogHeader>
            <DialogTitle>{t('consent.title')}</DialogTitle>
            <DialogDescription>
              {accountType === 'expert' ? t('expert.consentBody') : t('consent.body')}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">{common('action.cancel')}</Button>
            </DialogClose>
            <Button onClick={() => void submit()}>{t('consent.accept')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={guard.blocked !== null}
        onOpenChange={(open) => {
          if (!open) {
            guard.release();
          }
        }}
      >
        <DialogContent closeLabel={common('action.close')}>
          <DialogHeader>
            <DialogTitle>{t('guard.title')}</DialogTitle>
            <DialogDescription>{t('guard.body')}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={guard.release}>
              {t('guard.stay')}
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                const target = guard.blocked;
                form.reset(toFormValues(stored, accountType));
                guard.release();
                if (target !== null) {
                  router.push(
                    target.href,
                    target.locale === null ? undefined : { locale: target.locale },
                  );
                }
              }}
            >
              {t('guard.leave')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Form>
  );
}
