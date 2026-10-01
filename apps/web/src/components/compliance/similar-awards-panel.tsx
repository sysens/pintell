'use client';

import { TrophyIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback } from 'react';

import { PanelFrame } from '@/components/tender-detail/panel-frame';
import { Link, usePathname } from '@/i18n/navigation';
import { useCitationDock, type DockedCitation } from '@/lib/citations/dock-store';
import { useSimilarAwards } from '@/lib/compliance/queries';
import { routes } from '@/lib/routes';

import { PanelState } from './panel-state';
import { SimilarAwardRow } from './similar-award-row';

/**
 * Contracts awarded for similar work (legacy L-39 `SimilarWinnersPanel`): who
 * won, who else bid, and the sentence each match was made on, which opens in
 * its own notice. A page with its own docked pane passes `onOpenPassage`;
 * otherwise the passage opens in the citation dock of the page.
 */
export function SimilarAwardsPanel({
  tenderId,
  limit = 5,
  onOpenPassage,
}: {
  tenderId: string;
  limit?: number;
  onOpenPassage?: (passage: DockedCitation) => void;
}) {
  const t = useTranslations('webCompliance.similar');
  const query = useSimilarAwards(tenderId, limit);
  const pathname = usePathname();
  const show = useCitationDock((state) => state.show);
  const open = useCallback(
    (passage: DockedCitation) => {
      if (onOpenPassage === undefined) {
        show(passage, pathname);
      } else {
        onOpenPassage(passage);
      }
    },
    [onOpenPassage, show, pathname],
  );
  return (
    <PanelFrame
      title={t('title')}
      icon={<TrophyIcon aria-hidden="true" />}
      description={t('lead')}
      action={
        limit < 20 ? (
          <Link
            href={routes.tenderTool(tenderId, 'similar-awards')}
            className="text-link focus-visible:ring-ring rounded-sm text-xs font-semibold outline-none hover:underline focus-visible:ring-2 max-sm:inline-flex max-sm:min-h-11 max-sm:items-center"
          >
            {t('viewAll')}
          </Link>
        ) : undefined
      }
    >
      <PanelState data={query.data} error={query.error} onRetry={() => void query.refetch()}>
        {(data) =>
          data.items.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t('none')}</p>
          ) : (
            <div className="flex flex-col gap-3">
              <ul className="flex flex-col gap-3">
                {data.items.map((award) => (
                  <SimilarAwardRow key={award.noticeId} award={award} onOpenPassage={open} />
                ))}
              </ul>
              <p className="text-muted-foreground text-xs">{t('note')}</p>
            </div>
          )
        }
      </PanelState>
    </PanelFrame>
  );
}
