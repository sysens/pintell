'use client';

import type { TenderExperts } from '@pintell/contracts';
import { Badge } from '@pintell/ui';
import { UserSearchIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { PanelFrame } from '@/components/tender-detail/panel-frame';
import { ExpertCard } from '@/components/experts/expert-card';
import { Link } from '@/i18n/navigation';
import { useTenderExperts } from '@/lib/compliance/queries';
import { routes } from '@/lib/routes';

import { EvidenceQuote } from './evidence-quote';
import { PanelState } from './panel-state';

/**
 * Positions whose quote was not found in the source are counted, never shown:
 * they measure the extraction, not the tender (legacy `NoticeExpertsPanel`).
 */
function Withheld({ count }: { count: number }) {
  const t = useTranslations('webCompliance.experts');
  return count === 0 ? null : (
    <p className="text-muted-foreground text-xs">{t('withheld', { count })}</p>
  );
}

function Positions({ data }: { data: TenderExperts }) {
  const t = useTranslations('webCompliance.experts');
  const states = useTranslations('enums.extractionState');
  if (data.positions.length === 0) {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-muted-foreground text-sm">
          {data.extraction.state === 'done'
            ? t('none')
            : t('notReady', { state: states(data.extraction.state) })}
        </p>
        <Withheld count={data.excluded.notFound} />
      </div>
    );
  }
  // Rendered from the positions, candidates looked up per position — never the reverse.
  const candidates = new Map(data.candidates.map((group) => [group.roleSlug, group]));
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-4">
        {data.positions.map((position) => {
          const group = position.roleSlug === null ? undefined : candidates.get(position.roleSlug);
          return (
            <li
              key={position.id}
              className="flex flex-col gap-2 border-b pb-4 last:border-b-0 last:pb-0"
            >
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-heading text-sm font-bold">{position.title}</h3>
                <Badge variant="secondary">{t('count', { count: position.count })}</Badge>
                {position.isMandatory ? <Badge variant="outline">{t('mandatory')}</Badge> : null}
              </div>
              <EvidenceQuote
                quote={position.evidenceQuote}
                fromDocument={position.sourceDocumentId !== null}
              />
              {position.roleSlug === null ? (
                <p className="text-muted-foreground text-xs">{t('noRole')}</p>
              ) : group === undefined || group.experts.length === 0 ? (
                <p className="text-muted-foreground text-xs">{t('noCandidates')}</p>
              ) : (
                <div className="flex flex-col gap-2">
                  <p className="text-xs font-semibold">{t('candidates', { total: group.total })}</p>
                  <div className="border-heading grid gap-x-6 border-t @xl:grid-cols-2">
                    {group.experts.map((expert) => (
                      <ExpertCard key={expert.id} expert={expert} headingLevel={4} />
                    ))}
                  </div>
                  {group.total > group.experts.length ? (
                    <Link
                      href={`${routes.experts}?role=${encodeURIComponent(group.roleSlug)}`}
                      className="text-link text-xs font-semibold hover:underline"
                    >
                      {t('viewAll', { total: group.total })}
                    </Link>
                  ) : null}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <Withheld count={data.excluded.notFound} />
    </div>
  );
}

/** Legacy L-56: the expert positions a tender names and who in the directory might fill them. */
export function ExpertPositionsPanel({ tenderId }: { tenderId: string }) {
  const t = useTranslations('webCompliance.experts');
  const query = useTenderExperts(tenderId);
  return (
    <PanelFrame
      title={t('title')}
      icon={<UserSearchIcon aria-hidden="true" />}
      description={t('lead')}
    >
      <div className="flex flex-col gap-3">
        <PanelState data={query.data} error={query.error} onRetry={() => void query.refetch()}>
          {(data) => <Positions data={data} />}
        </PanelState>
      </div>
    </PanelFrame>
  );
}
