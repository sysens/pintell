'use client';

import type { ExpertRoleRef } from '@pintell/contracts';
import { Badge } from '@pintell/ui';
import { useLocale, useTranslations } from 'next-intl';
import { useId } from 'react';

import { SectionCard } from '@/components/data/section-card';

import type { ExpertDraft } from './draft';
import { Field } from './form-field';
import { TermPicker } from './term-picker';
import type { DraftProblems } from './validate';

/**
 * Roles are shown, never edited (legacy D70): the API derives them from the jobs on save.
 * A new profile has none yet; an existing one lists what was derived last time.
 */
function RolesReadout({ roles }: { roles: readonly ExpertRoleRef[] | null }) {
  const t = useTranslations('consoleExpertForm');
  const locale = useLocale();
  const labelId = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <span id={labelId} className="text-foreground text-sm leading-none font-semibold">
        {t('field.roles')}
      </span>
      {roles !== null && roles.length > 0 ? (
        <ul aria-labelledby={labelId} className="flex flex-wrap gap-1.5">
          {roles.map((role) => (
            <li key={role.slug}>
              <Badge variant="outline" title={role.familyName[locale]}>
                {role.name[locale]}
              </Badge>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="text-muted-foreground text-xs">
        {roles === null
          ? t('hint.rolesCreate')
          : roles.length === 0
            ? t('hint.rolesEmpty')
            : t('hint.rolesEdit')}
      </p>
    </div>
  );
}

/** Jobs (which decide the roles), the derived roles, and skills. */
export function JobsSection({
  draft,
  patch,
  problems,
  roles,
}: {
  draft: ExpertDraft;
  patch: (change: Partial<ExpertDraft>) => void;
  problems: DraftProblems;
  /** The saved roles when editing; null for a new expert. */
  roles: readonly ExpertRoleRef[] | null;
}) {
  const t = useTranslations('consoleExpertForm');
  const { fields } = problems;
  return (
    <SectionCard title={t('section.jobs')} description={t('section.jobsDescription')}>
      <div className="grid gap-4">
        <Field label={t('field.jobs')} hint={t('hint.jobs')} problem={fields.jobIds}>
          {(control) => (
            <TermPicker
              kind="job"
              multiple
              id={control.id}
              labelledBy={control.labelId}
              describedBy={control.describedBy}
              invalid={control.invalid}
              value={draft.jobs}
              onChange={(jobs) => {
                patch({ jobs });
              }}
            />
          )}
        </Field>
        <RolesReadout roles={roles} />
        <Field label={t('field.skills')} problem={fields.skillIds}>
          {(control) => (
            <TermPicker
              kind="skill"
              multiple
              id={control.id}
              labelledBy={control.labelId}
              describedBy={control.describedBy}
              invalid={control.invalid}
              value={draft.skills}
              onChange={(skills) => {
                patch({ skills });
              }}
            />
          )}
        </Field>
      </div>
    </SectionCard>
  );
}
