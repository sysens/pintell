'use client';

import type { ExpertDirectorySort } from '@pintell/contracts';
import { SelectField } from '@pintell/ui';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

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
      <SelectField
        id={id}
        value={query.sort ?? 'name'}
        onValueChange={(next) => {
          const sort = sorts.find((value) => value === next);
          router.push(expertsHref(updateExpertQuery(query, { sort })), { scroll: false });
        }}
        options={sorts.map((sort) => ({ value: sort, label: t(sort) }))}
        size="sm"
        className="w-fit max-sm:data-[size=sm]:h-9"
      />
    </div>
  );
}
