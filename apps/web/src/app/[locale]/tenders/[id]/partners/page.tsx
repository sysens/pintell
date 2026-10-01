import type { Metadata } from 'next';

import { PartnersPanel } from '@/components/compliance/partners-panel';
import { Container } from '@/components/layout/container';
import { ClientMessages } from '@/components/member/client-messages';
import { ToolHeader } from '@/components/tender-tools/tool-header';
import { loadToolPage, toolMetadata } from '@/lib/tenders/tool-page';

type Props = PageProps<'/[locale]/tenders/[id]/partners'>;

export function generateMetadata({ params }: Props): Promise<Metadata> {
  return toolMetadata(params, 'partners');
}

/** Joint-venture partner suggestions with the awards behind each. */
export default async function PartnersPage({ params }: Props) {
  const { locale, tender } = await loadToolPage(params, 'partners');
  return (
    <ClientMessages locale={locale} namespaces={['webCompliance', 'enums', 'countries']}>
      <ToolHeader tender={tender} tool="partners" />
      <div className="bg-canvas flex-1">
        <Container className="py-6">
          <PartnersPanel tenderId={tender.id} limit={30} />
        </Container>
      </div>
    </ClientMessages>
  );
}
