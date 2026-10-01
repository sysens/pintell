import type { Metadata } from 'next';

import { DockSplit } from '@/components/citations/dock-split';
import { SimilarAwardsPanel } from '@/components/compliance/similar-awards-panel';
import { Container } from '@/components/layout/container';
import { ClientMessages } from '@/components/member/client-messages';
import { ToolHeader } from '@/components/tender-tools/tool-header';
import { loadToolPage, toolMetadata } from '@/lib/tenders/tool-page';

type Props = PageProps<'/[locale]/tenders/[id]/similar-awards'>;

export function generateMetadata({ params }: Props): Promise<Metadata> {
  return toolMetadata(params, 'similar-awards');
}

/**
 * Contracts awarded for comparable work, each with the passage the match
 * rests on; a passage opens in the citation dock beside the list.
 */
export default async function SimilarAwardsPage({ params }: Props) {
  const { locale, tender } = await loadToolPage(params, 'similar-awards');
  return (
    <ClientMessages locale={locale} namespaces={['webCompliance', 'webChat', 'enums', 'countries']}>
      <ToolHeader tender={tender} tool="similar-awards" />
      <div className="bg-canvas flex flex-1 flex-col">
        <DockSplit>
          <Container className="py-6">
            <SimilarAwardsPanel tenderId={tender.id} limit={20} />
          </Container>
        </DockSplit>
      </div>
    </ClientMessages>
  );
}
