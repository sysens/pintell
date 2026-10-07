'use client';

import type { AccountType } from '@pintell/contracts';
import { useTranslations } from 'next-intl';

import { profileAnchor } from '@/lib/profile/anchors';
import { isProfileEntity } from '@/lib/profile/entities';
import type { SaveIssue } from '@/lib/profile/save-issues';

import { useProfileLabels } from './use-profile-labels';

/**
 * Every field a refused save named, with what to correct and a link to it:
 * the inputs carry the same message, but a long profile hides most of them.
 * `anchorPrefix` and `title` point the list at a JV partner's editor instead.
 */
export function SaveIssuesList({
  issues,
  accountType,
  anchorPrefix = '',
  title,
}: {
  issues: readonly SaveIssue[];
  accountType: AccountType;
  anchorPrefix?: string;
  title?: string;
}) {
  const t = useTranslations('webProfile');
  const errors = useTranslations('errors.field');
  const { scalar, recordField } = useProfileLabels(accountType);
  if (issues.length === 0) {
    return null;
  }

  const fieldName = ({ target }: SaveIssue): string => {
    switch (target.kind) {
      case 'scalar':
        return scalar(target.key);
      case 'evidence':
        return t('saveIssues.evidenceOf', { field: scalar(target.key) });
      case 'record':
        return t('saveIssues.record', {
          collection: isProfileEntity(target.entity)
            ? t(`collections.${target.entity}.title`)
            : target.entity,
          number: target.index + 1,
          field: recordField(target.entity, target.key),
        });
    }
  };

  return (
    <div role="alert" className="flex w-full flex-col gap-1 text-sm sm:order-first">
      <p className="text-destructive-foreground font-medium">{title ?? t('saveIssues.title')}</p>
      <ul className="flex list-disc flex-col gap-0.5 pl-5 text-xs">
        {issues.map((issue) => (
          <li key={issue.path}>
            <a
              href={`#${anchorPrefix}${
                issue.target.kind === 'record'
                  ? profileAnchor.collection(issue.target.entity)
                  : profileAnchor.scalar(issue.target.key)
              }`}
              className="text-foreground underline-offset-2 hover:underline"
            >
              {fieldName(issue)}
            </a>
            {': '}
            {issue.code === 'other' ? errors('custom') : t(`field.issue.${issue.code}`)}
          </li>
        ))}
      </ul>
    </div>
  );
}
