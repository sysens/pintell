'use client';

import type { AccountType, ConsoleVendorProfile } from '@pintell/contracts';
import { KeyValueList, Skeleton } from '@pintell/ui';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';

import { SectionCard } from '@/components/data/section-card';
import { QueryError } from '@/components/feedback/query-error';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import type { Formatters } from '@/lib/format/use-format';
import { useUpstreamLabel } from '@/lib/i18n/use-upstream-label';

import { collectionEntries, declaredCounts, scalarEntries, scalarSections } from './vendor-profile';
import { CollectionSection, ScalarList } from './vendor-profile-sections';

function ProfileBasics({ profile, format }: { profile: ConsoleVendorProfile; format: Formatters }) {
  const t = useTranslations('consoleOrganizations.vendorProfile');
  const tEnums = useTranslations('enums');
  const countryLabel = useUpstreamLabel('country');
  const savedBy = profile.updatedBy?.name ?? null;
  const saved =
    profile.updatedAt === null
      ? null
      : savedBy === null
        ? format.dateTime(profile.updatedAt)
        : t('savedBy', { time: format.dateTime(profile.updatedAt), name: savedBy });
  return (
    <KeyValueList
      items={[
        {
          id: 'kind',
          label: t('kind'),
          value:
            profile.kind === null ? t('undeclared') : tEnums(`organizationKind.${profile.kind}`),
        },
        {
          id: 'country',
          label: t('country'),
          value: profile.country === null ? t('undeclared') : countryLabel(profile.country),
        },
        {
          id: 'sectors',
          label: t('sectors'),
          value:
            profile.sectors.length === 0
              ? t('noneChosen')
              : profile.sectors.map((sector) => tEnums(`category.${sector}`)).join(', '),
        },
        {
          id: 'countries',
          label: t('countries'),
          value:
            profile.countries.length === 0
              ? t('noneChosen')
              : profile.countries.map((country) => countryLabel(country)).join(', '),
        },
        { id: 'saved', label: t('saved'), value: saved },
        {
          id: 'consented',
          label: t('consented'),
          value:
            profile.consentedAt === null ? t('notConsented') : format.dateTime(profile.consentedAt),
        },
      ]}
    />
  );
}

/**
 * The organization's declared profile, read-only (legacy admin VendorProfile): the fields
 * the vendor edits on the web, each declared or not, a company's in its M3 sections, and
 * every record collection in its explicit state — not declared, declared none, or its
 * records. An expert account shows its expert profile (degree, languages, education,
 * assignments) instead of a company's.
 */
export function VendorProfileCard({
  organizationId,
  accountType,
  format,
}: {
  organizationId: string;
  accountType: AccountType;
  format: Formatters;
}) {
  const t = useTranslations('consoleOrganizations.vendorProfile');
  const tSection = useTranslations('enums.profileSection');
  const expert = accountType === 'expert';
  const title = expert ? t('expertTitle') : t('title');
  const description = expert ? t('expertDescription') : t('description');
  const api = useApi();
  const query = useQuery({
    queryKey: queryKeys.organizations.profile(organizationId),
    queryFn: ({ signal }) => api.console.organizations.profile(organizationId, { signal }),
  });
  const capability = query.data?.capability;
  const sections = useMemo(
    () =>
      capability === undefined
        ? null
        : {
            scalars: scalarEntries(capability, accountType),
            collections: collectionEntries(capability, accountType),
          },
    [capability, accountType],
  );

  if (query.data === undefined || sections === null) {
    return (
      <SectionCard title={title} description={description}>
        {query.isError ? (
          <QueryError error={query.error} onRetry={() => void query.refetch()} />
        ) : (
          <Skeleton className="h-40" />
        )}
      </SectionCard>
    );
  }

  const profile = query.data;
  return (
    <SectionCard title={title} description={description}>
      <div className="flex flex-col gap-5">
        <p className="text-muted-foreground text-sm">
          {profile.updatedAt === null
            ? t('notSaved')
            : t('declared', { ...declaredCounts(profile.capability, accountType) })}
        </p>
        <ProfileBasics profile={profile} format={format} />
        {expert ? (
          <section className="flex flex-col gap-2" aria-label={t('expertScalars')}>
            <h3 className="text-sm font-semibold">{t('expertScalars')}</h3>
            <ScalarList entries={sections.scalars.fields} format={format} />
          </section>
        ) : (
          scalarSections(sections.scalars.fields).map((group) => (
            <section
              key={group.section}
              className="flex flex-col gap-2"
              aria-label={tSection(group.section)}
            >
              <h3 className="text-sm font-semibold">{tSection(group.section)}</h3>
              <ScalarList entries={group.fields} format={format} />
            </section>
          ))
        )}
        {sections.scalars.others.length === 0 ? null : (
          <section className="flex flex-col gap-2" aria-label={t('otherValues')}>
            <h3 className="text-sm font-semibold">{t('otherValues')}</h3>
            <ScalarList entries={sections.scalars.others} format={format} />
          </section>
        )}
        {sections.collections.map((entry) => (
          <CollectionSection key={entry.entity} entry={entry} format={format} />
        ))}
      </div>
    </SectionCard>
  );
}
