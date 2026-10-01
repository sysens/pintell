'use client';

import { Button, PageHeader } from '@pintell/ui';
import { ArrowLeftIcon } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { useFormat } from '@/lib/format/use-format';

import { ClassificationCard } from './classification-card';
import { HarvestCard } from './harvest-card';
import { PruneCard } from './prune-card';

/**
 * Pipeline maintenance (legacy `harvest_documents`, `enrich_tenders`,
 * `prune_out_of_scope`): what the harvest and the classifier have reached, runs over
 * either, and the out-of-scope prune.
 */
export function OperationsView() {
  const t = useTranslations('consoleIngestion.operations');
  const format = useFormat();
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t('title')}
        description={t('description')}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/ingestion">
              <ArrowLeftIcon aria-hidden="true" />
              {t('back')}
            </Link>
          </Button>
        }
      />
      <HarvestCard format={format} />
      <ClassificationCard format={format} />
      <PruneCard format={format} />
    </div>
  );
}
