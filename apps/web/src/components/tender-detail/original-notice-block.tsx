import { SafeHtml } from '@pintell/ui';
import { ChevronRightIcon, ScrollTextIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { htmlToPlainText } from '@/lib/format/plain-text';
import type { DetailViewer } from '@/lib/tenders/opportunity-blocks';

import { OpportunityBlock } from './opportunity-block';

/**
 * The notice as the bank published it, kept as the source of every block
 * above and closed by default: the structured blocks are what a vendor
 * reads, this is what they check them against.
 */
export function OriginalNoticeBlock({ html, viewer }: { html: string; viewer: DetailViewer }) {
  const t = useTranslations('webTenders.original');
  const sections = useTranslations('webTenders.sections');
  const body = useTranslations('webTenders.body');
  return (
    <OpportunityBlock
      id="original-notice"
      viewer={viewer}
      title={sections('originalNotice')}
      icon={<ScrollTextIcon aria-hidden="true" />}
      description={t('hint')}
    >
      <details className="group">
        <summary className="text-heading hover:bg-accent focus-visible:ring-ring -mx-2 flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-md px-2 text-sm font-semibold outline-none focus-visible:ring-2 [&::-webkit-details-marker]:hidden">
          <ChevronRightIcon
            aria-hidden="true"
            className="text-muted-foreground size-4 transition-transform duration-150 group-open:rotate-90"
          />
          {t('show')}
        </summary>
        <div className="mt-3 border-t pt-4">
          <SafeHtml
            html={html}
            empty={<p className="text-muted-foreground text-sm">{body('empty')}</p>}
            fallback={<div className="text-sm whitespace-pre-line">{htmlToPlainText(html)}</div>}
            className="text-sm"
          />
        </div>
      </details>
    </OpportunityBlock>
  );
}
