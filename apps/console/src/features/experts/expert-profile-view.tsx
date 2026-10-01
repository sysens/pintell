'use client';

import { isApiRequestError } from '@pintell/api-client';
import type { ConsoleExpert } from '@pintell/contracts';
import { Button, EmptyState, PageHeader, Skeleton } from '@pintell/ui';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeftIcon, PencilIcon, Trash2Icon } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { SectionCard } from '@/components/data/section-card';
import { ToneBadge } from '@/components/data/tone-badge';
import { ConfirmActionButton } from '@/components/feedback/confirm-action-button';
import { QueryError } from '@/components/feedback/query-error';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import { useFormat } from '@/lib/format/use-format';

import { expertHref } from './expert-columns';
import { ExpertAvatar } from './expert-avatar';
import { EducationSection, ExperienceSection } from './profile-career';
import { CertificatesSection, LanguagesSection, MembershipsSection } from './profile-credentials';
import { ContactSection, RecordSection, WorkSection } from './profile-side';
import { useDeleteExpert } from './use-expert-mutations';
import { useRoleLabel } from './use-localized';

function BackLink() {
  const t = useTranslations('consoleExperts.profile');
  return (
    <Button asChild variant="link" size="sm" className="h-auto self-start px-0">
      <Link href="/experts">
        <ArrowLeftIcon aria-hidden="true" />
        {t('back')}
      </Link>
    </Button>
  );
}

function ProfileHeader({ expert }: { expert: ConsoleExpert }) {
  const t = useTranslations('consoleExperts.profile');
  const tRow = useTranslations('consoleExperts.row');
  const format = useFormat();
  const roleLabel = useRoleLabel();
  const router = useRouter();
  const remove = useDeleteExpert(() => {
    router.push('/experts');
  });
  return (
    <div className="flex items-start gap-4">
      <ExpertAvatar
        name={expert.fullName}
        photoUrl={expert.photoUrl}
        alt={t('photo', { name: expert.fullName })}
        className="size-20 text-lg"
      />
      <PageHeader
        className="min-w-0 flex-1"
        title={expert.fullName}
        description={expert.briefInfo}
        meta={
          <>
            {expert.category === null ? (
              <ToneBadge tone="neutral">{t('noCategory')}</ToneBadge>
            ) : (
              <ToneBadge tone="info">{expert.category.name}</ToneBadge>
            )}
            {expert.roles.length === 0 ? (
              <span className="text-muted-foreground">{t('noRole')}</span>
            ) : (
              expert.roles.map((role) => (
                <span key={role.slug} className="font-semibold">
                  {roleLabel(role)}
                </span>
              ))
            )}
            <span className="text-muted-foreground">
              {t('updated', { date: format.date(expert.updatedAt) })}
            </span>
          </>
        }
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href={`${expertHref(expert.id)}/edit`}>
                <PencilIcon aria-hidden="true" />
                {t('edit')}
              </Link>
            </Button>
            <ConfirmActionButton
              mutation={remove}
              variables={{ id: expert.id, name: expert.fullName }}
              className="text-destructive"
              icon={<Trash2Icon aria-hidden="true" />}
              label={t('delete')}
              title={tRow('deleteTitle', { name: expert.fullName })}
              description={tRow('deleteBody')}
              destructive
            />
          </>
        }
      />
    </div>
  );
}

/** One expert's profile (L-53): everything the edit form holds, read-only, plus bookkeeping. */
export function ExpertProfileView({ id }: { id: string }) {
  const t = useTranslations('consoleExperts.profile');
  const api = useApi();
  const query = useQuery({
    queryKey: queryKeys.experts.detail(id),
    queryFn: ({ signal }) => api.console.experts.get(id, { signal }),
  });

  if (query.data === undefined) {
    if (query.isError) {
      const missing = isApiRequestError(query.error) && query.error.code === 'not_found';
      return (
        <div className="flex flex-col gap-4">
          <BackLink />
          {missing ? (
            <EmptyState title={t('notFound')} description={t('notFoundBody')} />
          ) : (
            <QueryError error={query.error} onRetry={() => void query.refetch()} />
          )}
        </div>
      );
    }
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        <BackLink />
        <div className="flex gap-4">
          <Skeleton className="size-20" />
          <Skeleton className="h-20 flex-1" />
        </div>
        <Skeleton className="h-64" />
      </div>
    );
  }

  const expert = query.data;
  return (
    <div className="flex flex-col gap-4">
      <BackLink />
      <ProfileHeader expert={expert} />
      <div className="grid gap-4 xl:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-4 xl:col-span-2">
          <SectionCard title={t('about')}>
            {expert.about === null ? (
              <p className="text-muted-foreground text-sm">{t('none')}</p>
            ) : (
              <p className="text-sm whitespace-pre-line">{expert.about}</p>
            )}
          </SectionCard>
          <ExperienceSection experiences={expert.experiences} />
          <EducationSection educations={expert.educations} />
          <CertificatesSection certificates={expert.certificates} />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <ContactSection expert={expert} />
          <WorkSection expert={expert} />
          <LanguagesSection languages={expert.languages} />
          <MembershipsSection memberships={expert.organizations} />
          <RecordSection expert={expert} />
        </div>
      </div>
    </div>
  );
}
