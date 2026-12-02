'use client';

import type { ConsoleExpert, ExpertRoleRef } from '@pintell/contracts';
import { useTranslations } from 'next-intl';
import { useRef, useState, type SubmitEvent } from 'react';

import { SectionCard } from '@/components/data/section-card';
import { ConfirmDialog } from '@/components/feedback/confirm-dialog';

import type { CategoryChoice } from './categories';
import { CertificateRows } from './certificate-rows';
import type {
  CertificateDraft,
  EducationDraft,
  ExperienceDraft,
  ExpertDraft,
  LanguageDraft,
  MembershipDraft,
} from './draft';
import { EducationRows } from './education-rows';
import { ExperienceRows } from './experience-rows';
import { FormActions, type SaveBlock } from './form-actions';
import { JobsSection } from './jobs-section';
import { LanguageRows } from './language-rows';
import { MembershipRows } from './membership-rows';
import { ProfileSection } from './profile-section';
import { useDuplicateCheck } from './use-duplicate-check';
import { useLeaveWarning, useSaveExpert } from './use-save-expert';
import { checkDraft, visibleProblems } from './validate';

export interface ExpertFormProps {
  /** The expert being edited; null creates a new one. */
  expertId: string | null;
  initialDraft: ExpertDraft;
  categories: readonly CategoryChoice[];
  /** Saved roles when editing (read-only, derived from jobs); null for a new expert. */
  roles: readonly ExpertRoleRef[] | null;
  savedPhoto: { key: string; url: string } | null;
  onCategoryChange?: (categoryId: string) => void;
  onSaved: (expert: ConsoleExpert) => void;
  onLeave: () => void;
}

type Rows<T> = (update: (rows: T[]) => T[]) => void;

/**
 * The expert CV form (L-53). The draft is checked with the contract's `expertInputSchema`
 * on every change; problems show next to their field once a save has been attempted
 * (a date order mistake at once). Saving waits for a running photo upload and is blocked
 * while the duplicate check finds an existing expert.
 */
export function ExpertForm({
  expertId,
  initialDraft,
  categories,
  roles,
  savedPhoto,
  onCategoryChange,
  onSaved,
  onLeave,
}: ExpertFormProps) {
  const t = useTranslations('consoleExpertForm');
  const tConfirm = useTranslations('consoleLayout.confirm');
  const [initial] = useState(initialDraft);
  const [draft, setDraft] = useState(initial);
  const [submitted, setSubmitted] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const check = checkDraft(draft);
  const problems = visibleProblems(check, submitted);
  const duplicate = useDuplicateCheck({
    fullName: draft.fullName,
    linkedinUrl: draft.linkedinUrl,
    excludeId: expertId,
  });
  const save = useSaveExpert(expertId, onSaved);
  const dirty = draft !== initial && !save.isSuccess;
  useLeaveWarning(dirty);

  const blockedBy: SaveBlock = uploading
    ? 'upload'
    : duplicate.status === 'found' && duplicate.blocking
      ? 'duplicate'
      : duplicate.status === 'checking'
        ? 'checking'
        : null;

  const patch = (change: Partial<ExpertDraft>) => {
    setDraft((current) => ({ ...current, ...change }));
  };
  const experiences: Rows<ExperienceDraft> = (update) => {
    setDraft((current) => ({ ...current, experiences: update(current.experiences) }));
  };
  const educations: Rows<EducationDraft> = (update) => {
    setDraft((current) => ({ ...current, educations: update(current.educations) }));
  };
  const languages: Rows<LanguageDraft> = (update) => {
    setDraft((current) => ({ ...current, languages: update(current.languages) }));
  };
  const organizations: Rows<MembershipDraft> = (update) => {
    setDraft((current) => ({ ...current, organizations: update(current.organizations) }));
  };
  const certificates: Rows<CertificateDraft> = (update) => {
    setDraft((current) => ({ ...current, certificates: update(current.certificates) }));
  };

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending || blockedBy !== null) {
      return;
    }
    setSubmitted(true);
    if (!check.ok) {
      // After the problems render, take the operator to the first one.
      requestAnimationFrame(() => {
        formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      });
      return;
    }
    save.mutate(check.body);
  }

  return (
    <>
      <form ref={formRef} noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        <ProfileSection
          draft={draft}
          patch={patch}
          problems={problems}
          categories={categories}
          onCategoryChange={onCategoryChange}
          duplicate={duplicate}
          savedPhoto={savedPhoto}
          onUploadingChange={setUploading}
          focusName={expertId === null}
        />
        <JobsSection draft={draft} patch={patch} problems={problems} roles={roles} />
        <SectionCard title={t('section.experience')}>
          <ExperienceRows rows={draft.experiences} onChange={experiences} problems={problems} />
        </SectionCard>
        <SectionCard title={t('section.education')}>
          <EducationRows rows={draft.educations} onChange={educations} problems={problems} />
        </SectionCard>
        <SectionCard title={t('section.languages')}>
          <LanguageRows rows={draft.languages} onChange={languages} problems={problems} />
        </SectionCard>
        <SectionCard title={t('section.organizations')}>
          <MembershipRows rows={draft.organizations} onChange={organizations} problems={problems} />
        </SectionCard>
        <SectionCard title={t('section.certificates')}>
          <CertificateRows rows={draft.certificates} onChange={certificates} problems={problems} />
        </SectionCard>
        <FormActions
          creating={expertId === null}
          pending={save.isPending}
          blockedBy={blockedBy}
          invalid={submitted && !check.ok}
          error={save.error}
          onCancel={() => {
            if (dirty) {
              setConfirmLeave(true);
            } else {
              onLeave();
            }
          }}
        />
      </form>
      {/* Outside the form: the dialog's own form must not submit the expert form. */}
      <ConfirmDialog
        open={confirmLeave}
        onOpenChange={setConfirmLeave}
        title={t('actions.discardTitle')}
        description={t('actions.discardBody')}
        confirmLabel={t('actions.discard')}
        cancelLabel={t('actions.keepEditing')}
        pendingLabel={tConfirm('working')}
        pending={false}
        destructive
        onConfirm={() => {
          setConfirmLeave(false);
          onLeave();
        }}
      />
    </>
  );
}
