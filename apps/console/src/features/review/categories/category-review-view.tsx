'use client';

import { PageHeader } from '@pintell/ui';
import { useTranslations } from 'next-intl';

import { SectionCard } from '@/components/data/section-card';
import { useFormat } from '@/lib/format/use-format';

import { MAX_IMPORT_ROWS } from './category-csv';
import { ExportCard } from './export-card';
import { ImportCard } from './import-card';

/**
 * The category review round trip (L-13): notices out as a spreadsheet, corrected categories
 * back in. The rules of the import are stated up front because each one prevents a mistake
 * nobody can undo from here: a half-applied file, or an unedited re-import freezing rows.
 */
export function CategoryReviewView() {
  const t = useTranslations('consoleReview.categories');
  const format = useFormat();
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t('title')} description={t('description')} />
      <SectionCard title={t('rules.title')}>
        <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
          <li>{t('rules.columns')}</li>
          <li>{t('rules.allOrNothing')}</li>
          <li>{t('rules.manual')}</li>
          <li>{t('rules.unchanged')}</li>
          <li>{t('rules.limit', { limit: format.number(MAX_IMPORT_ROWS) })}</li>
        </ul>
      </SectionCard>
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <ExportCard />
        <ImportCard />
      </div>
    </div>
  );
}
