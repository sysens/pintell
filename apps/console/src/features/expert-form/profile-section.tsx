'use client';

import {
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from '@pintell/ui';
import { useTranslations } from 'next-intl';

import { SectionCard } from '@/components/data/section-card';

import type { CategoryChoice } from './categories';
import type { ExpertDraft } from './draft';
import { DuplicateStatus } from './duplicate-status';
import { Field, type FieldControl } from './form-field';
import { PhotoField } from './photo-field';
import { MAX_PHOTO_MEGABYTES } from './photo-upload';
import type { DuplicateCheck } from './use-duplicate-check';
import type { DraftProblems } from './validate';

function CategorySelect({
  control,
  value,
  choices,
  onChange,
}: {
  control: FieldControl;
  value: string | null;
  choices: readonly CategoryChoice[];
  onChange: (categoryId: string) => void;
}) {
  const t = useTranslations('consoleExpertForm.field');
  return (
    <Select
      value={value ?? ''}
      onValueChange={(next) => {
        const choice = choices.find((item) => item.id === next);
        if (choice !== undefined) {
          onChange(choice.id);
        }
      }}
    >
      <SelectTrigger
        id={control.id}
        aria-required="true"
        aria-describedby={control.describedBy}
        aria-invalid={control.invalid || undefined}
        className="w-full"
      >
        <SelectValue placeholder={t('categoryPlaceholder')} />
      </SelectTrigger>
      <SelectContent>
        {choices.map((choice) => (
          <SelectItem key={choice.id} value={choice.id}>
            {choice.inactive ? t('categoryInactive', { name: choice.name }) : choice.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export interface ProfileSectionProps {
  draft: ExpertDraft;
  patch: (change: Partial<ExpertDraft>) => void;
  problems: DraftProblems;
  categories: readonly CategoryChoice[];
  onCategoryChange: ((categoryId: string) => void) | undefined;
  duplicate: DuplicateCheck;
  savedPhoto: { key: string; url: string } | null;
  onUploadingChange: (uploading: boolean) => void;
  /** Right after the category step, the name is the next thing to type. */
  focusName: boolean;
}

/** Category, identity (name and LinkedIn, with the duplicate check), photo and texts. */
export function ProfileSection({
  draft,
  patch,
  problems,
  categories,
  onCategoryChange,
  duplicate,
  savedPhoto,
  onUploadingChange,
  focusName,
}: ProfileSectionProps) {
  const t = useTranslations('consoleExpertForm');
  const { fields } = problems;

  return (
    <SectionCard title={t('section.profile')} description={t('section.profileDescription')}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('field.category')} required problem={fields.categoryId}>
          {(control) => (
            <CategorySelect
              control={control}
              value={draft.categoryId}
              choices={categories}
              onChange={(categoryId) => {
                patch({ categoryId });
                onCategoryChange?.(categoryId);
              }}
            />
          )}
        </Field>
        <Field
          label={t('field.fullName')}
          required
          problem={fields.fullName}
          className="sm:col-start-1"
        >
          {(control) => (
            <Input
              id={control.id}
              value={draft.fullName}
              maxLength={200}
              autoComplete="off"
              autoFocus={focusName}
              aria-required="true"
              aria-describedby={control.describedBy}
              aria-invalid={control.invalid || undefined}
              onChange={(event) => {
                patch({ fullName: event.target.value });
              }}
            />
          )}
        </Field>
        <Field
          label={t('field.linkedinUrl')}
          hint={t('hint.linkedinUrl')}
          problem={fields.linkedinUrl}
        >
          {(control) => (
            <Input
              id={control.id}
              type="url"
              inputMode="url"
              value={draft.linkedinUrl}
              maxLength={2048}
              autoComplete="off"
              aria-describedby={control.describedBy}
              aria-invalid={control.invalid || undefined}
              onChange={(event) => {
                patch({ linkedinUrl: event.target.value });
              }}
            />
          )}
        </Field>
        <DuplicateStatus check={duplicate} />
        <Field
          label={t('field.photo')}
          hint={t('photo.hint', { size: MAX_PHOTO_MEGABYTES })}
          problem={fields.photoKey}
          className="sm:col-span-2"
        >
          {(control) => (
            <PhotoField
              control={control}
              photoKey={draft.photoKey}
              saved={savedPhoto}
              onChange={(photoKey) => {
                patch({ photoKey });
              }}
              onBusyChange={onUploadingChange}
            />
          )}
        </Field>
        <Field
          label={t('field.briefInfo')}
          hint={t('hint.briefInfo')}
          problem={fields.briefInfo}
          className="sm:col-span-2"
        >
          {(control) => (
            <Textarea
              id={control.id}
              rows={2}
              maxLength={500}
              aria-describedby={control.describedBy}
              aria-invalid={control.invalid || undefined}
              value={draft.briefInfo}
              onChange={(event) => {
                patch({ briefInfo: event.target.value });
              }}
            />
          )}
        </Field>
        <Field label={t('field.about')} problem={fields.about} className="sm:col-span-2">
          {(control) => (
            <Textarea
              id={control.id}
              rows={5}
              maxLength={10_000}
              aria-describedby={control.describedBy}
              aria-invalid={control.invalid || undefined}
              value={draft.about}
              onChange={(event) => {
                patch({ about: event.target.value });
              }}
            />
          )}
        </Field>
        <Field
          label={t('field.contactInfo')}
          problem={fields.contactInfo}
          className="sm:col-span-2"
        >
          {(control) => (
            <Textarea
              id={control.id}
              rows={3}
              maxLength={1000}
              aria-describedby={control.describedBy}
              aria-invalid={control.invalid || undefined}
              value={draft.contactInfo}
              onChange={(event) => {
                patch({ contactInfo: event.target.value });
              }}
            />
          )}
        </Field>
      </div>
    </SectionCard>
  );
}
