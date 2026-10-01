'use client';

import type { ExpertDirectorySort } from '@pintell/contracts';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { NativeSelect } from '@/components/market/native-select';
import { useRouter } from '@/i18n/navigation';
import { expertsHref, updateExpertQuery, type ExpertQuery } from '@/lib/experts/filters';

/** The directory order, kept in the URL with the filters. */
export function ExpertSort({
  query,
  sorts,
}: {
  query: ExpertQuery;
  sorts: readonly ExpertDirectorySort[];
}) {
  const t = useTranslations('webExperts.sort');
  const router = useRouter();
  const id = useId();
  return (
    <div className="flex items-center gap-2 text-sm">
      <label htmlFor={id} className="text-muted-foreground text-xs font-medium">
        {t('label')}
      </label>
      <NativeSelect
        id={id}
        value={query.sort ?? 'name'}
        onChange={(event) => {
          const sort = sorts.find((value) => value === event.target.value);
          router.push(expertsHref(updateExpertQuery(query, { sort })), { scroll: false });
        }}
        className="h-9 sm:h-8"
      >
        {sorts.map((sort) => (
          <option key={sort} value={sort}>
            {t(sort)}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}
