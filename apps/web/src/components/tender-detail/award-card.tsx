import type { TenderAward } from '@pintell/contracts';
import { KeyValueList } from '@pintell/ui';
import { TrophyIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { BidderGroups, useBidderLabels } from '@/components/awards/bidder-groups';
import { formatCalendarDate } from '@/lib/format/dates';
import { formatMoney } from '@/lib/format/numbers';
import type { DetailViewer } from '@/lib/tenders/opportunity-blocks';

import { OpportunityBlock } from './opportunity-block';

/** The award block of a contract award notice: when, how much, and the three bidder lists. */
export function AwardCard({ award, viewer }: { award: TenderAward; viewer: DetailViewer }) {
  const locale = useLocale();
  const t = useTranslations('webTenders.award');
  const labels = useBidderLabels('webTenders.award');
  return (
    <OpportunityBlock
      id="award"
      viewer={viewer}
      title={t('title')}
      icon={<TrophyIcon aria-hidden="true" />}
    >
      <div className="flex flex-col gap-4">
        <KeyValueList
          items={[
            {
              id: 'date',
              label: t('awardDate'),
              value: award.awardDate === null ? null : formatCalendarDate(award.awardDate, locale),
            },
            {
              id: 'price',
              label: t('contractPrice'),
              value: award.contractPrice === null ? null : formatMoney(award.contractPrice, locale),
            },
            { id: 'duration', label: t('duration'), value: award.contractDuration },
          ]}
        />
        <BidderGroups bidders={award.bidders} labels={labels} />
      </div>
    </OpportunityBlock>
  );
}
