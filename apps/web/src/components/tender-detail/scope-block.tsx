import type { TermsSummary } from '@pintell/contracts';
import { Badge } from '@pintell/ui';
import { ClipboardListIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import type { DetailViewer } from '@/lib/tenders/opportunity-blocks';

import { CollapsibleText } from './collapsible-text';
import { OpportunityBlock } from './opportunity-block';

type TermsText = 'objective' | 'scope' | 'outputs';
const TEXTS: readonly TermsText[] = ['objective', 'scope', 'outputs'];

function Chips({ title, values }: { title: string; values: readonly string[] }) {
  if (values.length === 0) {
    return null;
  }
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-heading text-sm font-semibold">{title}</h3>
      <ul className="flex flex-wrap gap-1.5">
        {values.map((value) => (
          <li key={value}>
            <Badge variant="secondary" radius="full" className="h-auto py-1 whitespace-normal">
              {value}
            </Badge>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * What the work is, from the bank's summary of the Terms of Reference: the
 * objective, the scope and the outputs, then the expertise and keywords.
 * Visitors get the notice's published opening in its place.
 */
export function ScopeBlock({
  terms,
  excerpt,
  viewer,
}: {
  terms: TermsSummary | null;
  /** The notice's published opening: the visitor's teaser. */
  excerpt: string | null;
  viewer: DetailViewer;
}) {
  const t = useTranslations('webTenders.scope');
  const sections = useTranslations('webTenders.sections');
  const more = useTranslations('common.action');
  const labels = { expand: more('showMore'), collapse: more('showLess') };
  return (
    <OpportunityBlock
      id="scope"
      viewer={viewer}
      title={sections('scope')}
      icon={<ClipboardListIcon aria-hidden="true" />}
      panelClassName="flex flex-col gap-5"
      teaser={
        excerpt === null ? undefined : (
          <div className="flex flex-col gap-3">
            <p className="text-sm leading-relaxed whitespace-pre-line">{excerpt}</p>
            <p className="text-muted-foreground text-xs">{t('teaserNote')}</p>
          </div>
        )
      }
    >
      {terms === null ? null : (
        <>
          {TEXTS.map((key) => {
            const text = terms[key];
            return text === null ? null : (
              <section key={key} aria-labelledby={`scope-${key}`} className="flex flex-col gap-2">
                <h3 id={`scope-${key}`} className="text-heading text-sm font-semibold">
                  {t(key)}
                </h3>
                <CollapsibleText text={text} labels={labels} />
              </section>
            );
          })}
          <Chips title={t('expertise')} values={terms.expertise} />
          <Chips title={t('keywords')} values={terms.keywords} />
        </>
      )}
    </OpportunityBlock>
  );
}
