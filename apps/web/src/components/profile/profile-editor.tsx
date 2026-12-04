'use client';

import type { AccountType, EvidenceDocument, VendorProfile } from '@pintell/contracts';
import { Form, toast, useZodForm } from '@pintell/ui';
import { useMutation } from '@tanstack/react-query';
import { InfoIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';

import { useRouter } from '@/i18n/navigation';
import { useApiClient, useApiErrorMessage } from '@/lib/api/browser';
import type { CountryOption } from '@/lib/i18n/countries';
import { withoutEvidence } from '@/lib/profile/evidence';
import {
  profileFormSchema,
  toFormValues,
  toProfileInput,
  type ProfileFormValues,
} from '@/lib/profile/form';
import { formWithoutEvidence } from '@/lib/profile/form-evidence';
import { type SaveIssue, saveIssues } from '@/lib/profile/save-issues';
import { editorSections } from '@/lib/profile/sections';
import { useUnsavedGuard } from '@/lib/profile/use-unsaved-guard';

import { CollectionEditor } from './collection-editor';
import { EvidenceDocumentsProvider } from './evidence-context';
import { EvidencePanel } from './evidence-panel';
import { PartnerScreening } from './partner-screening';
import { PartnersSection } from './partners-section';
import { ProfileBasics } from './profile-basics';
import { ConsentDialog, LeaveDialog } from './profile-dialogs';
import { ProfileNav } from './profile-nav';
import { ExpertScalars } from './profile-scalars';
import { ProfileSections } from './profile-sections';
import { SaveBar } from './save-bar';
import { ScreeningStatus } from './screening-status';

export interface ProfileEditorProps {
  profile: VendorProfile;
  /** The organization's evidence documents, newest first. */
  evidence: readonly EvidenceDocument[];
  /** A company edits its company profile; an expert, their expert profile. */
  accountType: AccountType;
  /** Organization admins edit; members read. */
  canEdit: boolean;
  countries: readonly CountryOption[];
  currentYear: number;
}

/**
 * Legacy L-61 and M3: what the account declares about itself, with the
 * fields its type asks for — a company's in the M3 sections A–J with the
 * sanctions screening and its JV partners (H), an expert's as one person's
 * record — and the documents that verify them. An empty field
 * is a question, not a "no": nothing is required beyond name and kind, and a
 * partly filled profile yields "not established yet" verdicts, never failures.
 */
export function ProfileEditor({
  profile,
  evidence,
  accountType,
  canEdit,
  countries,
  currentYear,
}: ProfileEditorProps) {
  const t = useTranslations('webProfile');
  const describe = useApiErrorMessage();
  const api = useApiClient();
  const router = useRouter();
  const [stored, setStored] = useState(profile);
  const [documents, setDocuments] = useState(evidence);
  const [issues, setIssues] = useState<readonly SaveIssue[]>([]);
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
    onMutate: () => {
      setIssues([]);
    },
    onSuccess: (saved) => {
      setStored(saved);
      form.reset(toFormValues(saved, accountType));
      toast.success(t('saved'));
    },
    onError: (error) => {
      // The API names each refused field (an unknown code, a document no
      // longer held, a contract entered twice): mark the input and list it.
      const refused = saveIssues(error);
      for (const issue of refused) {
        form.setError(issue.path, { type: 'server', message: issue.code });
      }
      setIssues(refused);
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

  /** A deleted document is unlinked from every fact, here as on the server. */
  const removeDocument = (documentId: string): void => {
    setDocuments((current) => current.filter((document) => document.id !== documentId));
    const next = withoutEvidence(stored, documentId);
    setStored(next);
    if (form.formState.isDirty) {
      form.reset(formWithoutEvidence(form.getValues(), documentId), { keepDefaultValues: true });
    } else {
      form.reset(toFormValues(next, accountType));
    }
  };

  const disabled = !canEdit || save.isPending;
  const expert = accountType === 'expert';
  return (
    <EvidenceDocumentsProvider value={documents}>
      <Form {...form}>
        <div className="grid items-start gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
          <aside className="hidden lg:sticky lg:top-20 lg:block">
            <ProfileNav accountType={accountType} />
          </aside>
          <div className="@container flex min-w-0 flex-col gap-5">
            <form
              onSubmit={(event) => void submit(event)}
              className="flex min-w-0 flex-col gap-5"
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
              {expert ? (
                <>
                  <ExpertScalars disabled={disabled} />
                  {editorSections('expert').flatMap((section) =>
                    section.collections.map((spec) => (
                      <CollectionEditor
                        key={spec.entity}
                        spec={spec}
                        accountType={accountType}
                        disabled={disabled}
                      />
                    )),
                  )}
                </>
              ) : (
                <ProfileSections disabled={disabled} extras={{ integrity: <ScreeningStatus /> }} />
              )}
              {canEdit ? (
                <SaveBar
                  accountType={accountType}
                  dirty={form.formState.isDirty}
                  pending={save.isPending}
                  error={save.error === null ? null : describe(save.error)}
                  issues={issues}
                  onDiscard={() => {
                    setIssues([]);
                    form.reset(toFormValues(stored, accountType));
                  }}
                />
              ) : null}
            </form>
            {expert ? null : (
              <>
                <PartnersSection
                  canEdit={canEdit}
                  countries={countries}
                  currentYear={currentYear}
                />
                <PartnerScreening />
              </>
            )}
            <EvidencePanel
              documents={documents}
              canEdit={canEdit}
              onUploaded={(document) => {
                setDocuments((current) => [document, ...current]);
              }}
              onRemoved={removeDocument}
            />
          </div>
        </div>
        <ConsentDialog
          open={consentOpen}
          expert={expert}
          onOpenChange={setConsentOpen}
          onAccept={() => void submit()}
        />
        <LeaveDialog
          open={guard.blocked !== null}
          onStay={guard.release}
          onLeave={() => {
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
        />
      </Form>
    </EvidenceDocumentsProvider>
  );
}
