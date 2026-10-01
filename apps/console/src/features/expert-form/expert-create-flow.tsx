'use client';

import type { ConsoleExpert } from '@pintell/contracts';
import { PageHeader, Skeleton } from '@pintell/ui';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';

import { QueryError } from '@/components/feedback/query-error';
import { queryKeys } from '@/lib/api/query-keys';

import { useExpertFormApi } from './api-context';
import { activeCategories, categoryChoices } from './categories';
import { CategoryStep } from './category-step';
import { emptyDraft } from './draft';
import { ExpertForm } from './expert-form';
import { FormBreadcrumb } from './form-breadcrumb';

export interface ExpertCreateFlowProps {
  /** The `?category=` of the address, when present and well-formed. */
  categoryId: string | undefined;
  /** `push` when the category step is answered, `replace` when the form's select changes. */
  onCategoryChange: (categoryId: string, history: 'push' | 'replace') => void;
  onSaved: (expert: ConsoleExpert) => void;
  onLeave: () => void;
}

/**
 * Adding an expert, category first (legacy D71): without an active category in the
 * address only the category step is shown; choosing one opens the CV form with it
 * preselected.
 */
export function ExpertCreateFlow({
  categoryId,
  onCategoryChange,
  onSaved,
  onLeave,
}: ExpertCreateFlowProps) {
  const t = useTranslations('consoleExpertForm');
  const api = useExpertFormApi();
  const query = useQuery({
    queryKey: queryKeys.expertCategories,
    queryFn: ({ signal }) => api.categories.list({ signal }),
  });
  const items = query.data?.items ?? [];
  const active = activeCategories(items);
  const chosen = active.find((category) => category.id === categoryId);

  // Once the form is open it stays open for its category, even if a background refetch
  // finds that category deactivated meanwhile; leaving the address's category (Back)
  // returns to the step.
  const [openFor, setOpenFor] = useState<string | null>(null);
  if (chosen !== undefined && openFor !== chosen.id) {
    setOpenFor(chosen.id);
  }
  if (categoryId === undefined && openFor !== null) {
    setOpenFor(null);
  }
  const formCategory = chosen?.id ?? (openFor !== null && openFor === categoryId ? openFor : null);

  let body: ReactNode;
  if (query.data === undefined) {
    body = query.isError ? (
      <QueryError error={query.error} onRetry={() => void query.refetch()} />
    ) : (
      <Skeleton className="h-48" />
    );
  } else if (formCategory === null) {
    body = (
      <CategoryStep
        categories={active}
        unavailable={categoryId !== undefined}
        onPick={(picked) => {
          onCategoryChange(picked, 'push');
        }}
      />
    );
  } else {
    // Kept open for a category deactivated meanwhile: still offer it, marked inactive.
    const kept = chosen === undefined ? items.find((item) => item.id === formCategory) : undefined;
    body = (
      <ExpertForm
        expertId={null}
        initialDraft={emptyDraft(formCategory)}
        categories={categoryChoices(items, kept ?? null)}
        roles={null}
        savedPhoto={null}
        onCategoryChange={(picked) => {
          onCategoryChange(picked, 'replace');
        }}
        onSaved={onSaved}
        onLeave={onLeave}
      />
    );
  }

  return (
    <div className="flex max-w-5xl flex-col gap-4">
      <PageHeader
        breadcrumb={<FormBreadcrumb expert={null} current={t('page.create')} />}
        title={t('page.createTitle')}
        description={formCategory === null ? undefined : t('page.createDescription')}
      />
      {body}
    </div>
  );
}
