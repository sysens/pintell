'use client';

import type { SearchResult } from '@pintell/contracts';
import { Badge, Button } from '@pintell/ui';
import { ArrowRightIcon, BookOpenTextIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Link, usePathname } from '@/i18n/navigation';
import { useCitationDock } from '@/lib/citations/dock-store';
import { recordHref, toDocked } from '@/lib/citations/docked';

/** One hit: what it is, where it sits, its snippet, and the way to read it in place. */
export function SearchResultItem({ result }: { result: SearchResult }) {
  const t = useTranslations('webSearch.result');
  const types = useTranslations('enums.citationSourceType');
  const pathname = usePathname();
  const show = useCitationDock((state) => state.show);
  const openKey = useCitationDock((state) => state.open?.key ?? null);
  const docked = toDocked({ ...result, sourceType: result.sourceType });
  const open = docked !== null && openKey === docked.key;
  return (
    <li className="bg-card hover:border-border-strong flex flex-col gap-3 rounded-lg border p-4 transition-colors duration-150 sm:p-5">
      <div className="text-muted-foreground flex flex-wrap items-center gap-2 text-xs">
        <Badge variant="outline" className="text-foreground">
          {types(result.sourceType)}
        </Badge>
        {result.page === null ? null : (
          <span className="tabular-nums">{t('page', { page: result.page })}</span>
        )}
      </div>
      <h3 className="text-heading text-[0.9375rem] leading-snug font-semibold">
        {result.noticeId === null ? (
          result.title
        ) : (
          <Link
            href={recordHref(result.noticeId)}
            className="focus-visible:ring-ring rounded-sm underline-offset-2 outline-none hover:underline focus-visible:ring-2"
          >
            {result.title}
          </Link>
        )}
      </h3>
      <blockquote className="text-foreground border-l-2 pl-3 text-sm leading-relaxed">
        {result.snippet}
      </blockquote>
      <div className="flex flex-wrap gap-2">
        {docked === null ? (
          <Button asChild size="sm" variant="outline" className="max-sm:h-11">
            <Link href={recordHref(result.noticeId)}>
              {result.noticeId === null ? t('openList') : t('openTender')}
              <ArrowRightIcon aria-hidden="true" />
            </Link>
          </Button>
        ) : (
          <Button
            size="sm"
            variant={open ? 'secondary' : 'outline'}
            aria-pressed={open}
            className="max-sm:h-11"
            onClick={() => {
              show(docked, pathname);
            }}
          >
            <BookOpenTextIcon aria-hidden="true" />
            {t('read')}
          </Button>
        )}
      </div>
    </li>
  );
}
