'use client';

import {
  confirmPositionRequirementsBodySchema,
  type ExpertSearchPosition,
  type PositionRequirements,
} from '@pintell/contracts';
import { Button, Input, Label, Textarea } from '@pintell/ui';
import { useMutation } from '@tanstack/react-query';
import { CircleCheckIcon, LoaderCircleIcon, PencilIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { useRouter } from '@/i18n/navigation';
import { useApiClient, useApiErrorMessage } from '@/lib/api/browser';
import { formatCalendarDate } from '@/lib/format/dates';

const FIGURES = [
  'generalExperienceYears',
  'specificExperienceYears',
  'similarAssignments',
  'similarAssignmentYears',
] as const;
const WORDS = ['specificExperience', 'education', 'languageRequirements'] as const;
type Field = (typeof FIGURES)[number] | (typeof WORDS)[number];
type Draft = Record<Field, string>;

function draftOf(position: PositionRequirements): Draft {
  const text = (value: string | number | null) => (value === null ? '' : String(value));
  return {
    generalExperienceYears: text(position.generalExperienceYears),
    specificExperienceYears: text(position.specificExperienceYears),
    similarAssignments: text(position.similarAssignments),
    similarAssignmentYears: text(position.similarAssignmentYears),
    specificExperience: text(position.specificExperience),
    education: text(position.education),
    languageRequirements: text(position.languageRequirements),
  };
}

/** What the form says, as the requirements the API takes: an empty field states nothing. */
function requirementsOf(draft: Draft) {
  const figure = (value: string) => (value.trim() === '' ? null : Number(value.replace(',', '.')));
  const words = (value: string) => (value.trim() === '' ? null : value.trim());
  return confirmPositionRequirementsBodySchema.safeParse({
    generalExperienceYears: figure(draft.generalExperienceYears),
    specificExperienceYears: figure(draft.specificExperienceYears),
    similarAssignments: figure(draft.similarAssignments),
    similarAssignmentYears: figure(draft.similarAssignmentYears),
    specificExperience: words(draft.specificExperience),
    education: words(draft.education),
    languageRequirements: words(draft.languageRequirements),
  });
}

/**
 * Where a member confirms what a position asks before relying on its experts:
 * as read, in one click, or corrected first. The experts and any AI check are
 * then held against what was confirmed; the page says who confirmed it and when.
 */
export function RequirementsConfirmation({
  searchId,
  position,
}: {
  searchId: string;
  position: ExpertSearchPosition;
}) {
  const t = useTranslations('webExperts.search.confirm');
  const locale = useLocale();
  const api = useApiClient();
  const router = useRouter();
  const describe = useApiErrorMessage();
  const formId = useId();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Draft>(() => draftOf(position));
  const [invalid, setInvalid] = useState(false);
  const save = useMutation({
    mutationFn: (body: PositionRequirements) =>
      api.organization.expertSearches.confirmRequirements(searchId, position.id, body),
    onSuccess: () => {
      setEditing(false);
      // The page reads the search again: the experts now follow what was confirmed.
      router.refresh();
    },
  });
  const { confirmation } = position;

  const submit = (draftToSave: Draft) => {
    const parsed = requirementsOf(draftToSave);
    setInvalid(!parsed.success);
    if (parsed.success) {
      save.mutate(parsed.data);
    }
  };

  return (
    <div className="bg-muted/30 flex flex-col gap-3 rounded-md border p-3" aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        {confirmation === null ? (
          <p className="text-muted-foreground max-w-prose text-xs leading-relaxed">
            {t('notConfirmed')}
          </p>
        ) : (
          <p className="text-foreground flex items-start gap-1.5 text-xs leading-relaxed">
            <CircleCheckIcon
              aria-hidden="true"
              className="text-success-foreground mt-px size-4 shrink-0"
            />
            <span>
              {confirmation.confirmedBy === null
                ? t('confirmedOn', {
                    date: formatCalendarDate(confirmation.confirmedAt.slice(0, 10), locale),
                  })
                : t('confirmedBy', {
                    date: formatCalendarDate(confirmation.confirmedAt.slice(0, 10), locale),
                    name: confirmation.confirmedBy,
                  })}
              {confirmation.edited ? ` ${t('edited')}` : null}
            </span>
          </p>
        )}
        {editing ? null : (
          <div className="flex flex-wrap gap-2">
            {confirmation === null ? (
              <Button
                size="sm"
                className="max-sm:h-11"
                disabled={save.isPending}
                onClick={() => {
                  submit(draftOf(position));
                }}
              >
                {save.isPending ? (
                  <LoaderCircleIcon aria-hidden="true" className="animate-spin" />
                ) : (
                  <CircleCheckIcon aria-hidden="true" />
                )}
                {t('confirm')}
              </Button>
            ) : null}
            <Button
              variant="outline"
              size="sm"
              className="max-sm:h-11"
              disabled={save.isPending}
              onClick={() => {
                setDraft(draftOf(position));
                setInvalid(false);
                setEditing(true);
              }}
            >
              <PencilIcon aria-hidden="true" />
              {t('correct')}
            </Button>
          </div>
        )}
      </div>
      {editing ? (
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            submit(draft);
          }}
        >
          <p className="text-muted-foreground text-xs">{t('hint')}</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {FIGURES.map((field) => (
              <div key={field} className="flex flex-col gap-1.5">
                <Label htmlFor={`${formId}-${field}`} className="text-xs">
                  {t(`field.${field}`)}
                </Label>
                <Input
                  id={`${formId}-${field}`}
                  inputMode="decimal"
                  value={draft[field]}
                  onChange={(event) => {
                    setDraft({ ...draft, [field]: event.target.value });
                  }}
                />
              </div>
            ))}
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {WORDS.map((field) => (
              <div key={field} className="flex flex-col gap-1.5">
                <Label htmlFor={`${formId}-${field}`} className="text-xs">
                  {t(`field.${field}`)}
                </Label>
                <Textarea
                  id={`${formId}-${field}`}
                  rows={3}
                  value={draft[field]}
                  onChange={(event) => {
                    setDraft({ ...draft, [field]: event.target.value });
                  }}
                />
              </div>
            ))}
          </div>
          {invalid ? (
            <p role="alert" className="text-destructive-foreground text-sm">
              {t('invalid')}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" className="max-sm:h-11" disabled={save.isPending}>
              {save.isPending ? (
                <LoaderCircleIcon aria-hidden="true" className="animate-spin" />
              ) : (
                <CircleCheckIcon aria-hidden="true" />
              )}
              {t('save')}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="max-sm:h-11"
              disabled={save.isPending}
              onClick={() => {
                setEditing(false);
              }}
            >
              {t('cancel')}
            </Button>
          </div>
        </form>
      ) : null}
      {save.error === null ? null : (
        <p role="alert" className="text-destructive-foreground text-sm">
          {describe(save.error)}
        </p>
      )}
    </div>
  );
}
