'use client';

import { isApiRequestError } from '@pintell/api-client';
import type { ConsoleExpert } from '@pintell/contracts';
import { Button, EmptyState, PageHeader, Skeleton } from '@pintell/ui';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { QueryError } from '@/components/feedback/query-error';
import { queryKeys } from '@/lib/api/query-keys';

import { useExpertFormApi } from './api-context';
import { categoryChoices } from './categories';
import { draftFromExpert } from './draft';
import { ExpertForm } from './expert-form';
import { FormBreadcrumb } from './form-breadcrumb';

export interface ExpertEditFlowProps {
  id: string;
  onSaved: (expert: ConsoleExpert) => void;
  onLeave: () => void;
}

/**
 * Editing a saved expert: the profile as the API returns it becomes the draft (photo key
 * included), and the category select keeps the profile's own category even when it has
 * since been deactivated.
 */
export function ExpertEditFlow({ id, onSaved, onLeave }: ExpertEditFlowProps) {
  const t = useTranslations('consoleExpertForm');
  const api = useExpertFormApi();
  const expert = useQuery({
    queryKey: queryKeys.experts.detail(id),
    queryFn: ({ signal }) => api.experts.get(id, { signal }),
  });
  const categories = useQuery({
    queryKey: queryKeys.expertCategories,
    queryFn: ({ signal }) => api.categories.list({ signal }),
  });

  if (expert.data === undefined || categories.data === undefined) {
    const header = (
      <PageHeader
        breadcrumb={<FormBreadcrumb expert={null} current={t('page.edit')} />}
        title={t('meta.edit')}
      />
    );
    if (expert.isError && isApiRequestError(expert.error) && expert.error.code === 'not_found') {
      return (
        <div className="flex max-w-5xl flex-col gap-4">
          {header}
          <EmptyState
            title={t('page.notFound')}
            action={
              <Button asChild variant="outline" size="sm">
                <Link href="/experts">{t('page.back')}</Link>
              </Button>
            }
          />
        </div>
      );
    }
    const failed = expert.isError ? expert : categories.isError ? categories : null;
    return (
      <div className="flex max-w-5xl flex-col gap-4" aria-busy={failed === null}>
        {header}
        {failed === null ? (
          <>
            <Skeleton className="h-64" />
            <Skeleton className="h-40" />
          </>
        ) : (
          <QueryError error={failed.error} onRetry={() => void failed.refetch()} />
        )}
      </div>
    );
  }

  const profile = expert.data;
  return (
    <div className="flex max-w-5xl flex-col gap-4">
      <PageHeader
        breadcrumb={
          <FormBreadcrumb
            expert={{ id: profile.id, name: profile.fullName }}
            current={t('page.edit')}
          />
        }
        title={t('page.editTitle', { name: profile.fullName })}
        description={t('page.editDescription')}
      />
      <ExpertForm
        key={profile.id}
        expertId={profile.id}
        initialDraft={draftFromExpert(profile)}
        categories={categoryChoices(categories.data.items, profile.category)}
        roles={profile.roles}
        savedPhoto={
          profile.photoKey === null || profile.photoUrl === null
            ? null
            : { key: profile.photoKey, url: profile.photoUrl }
        }
        onSaved={onSaved}
        onLeave={onLeave}
      />
    </div>
  );
}
