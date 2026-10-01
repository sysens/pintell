import type { Metadata } from 'next';

import { ExpertPositionsPanel } from '@/components/compliance/expert-positions-panel';
import { Container } from '@/components/layout/container';
import { ClientMessages } from '@/components/member/client-messages';
import { ToolHeader } from '@/components/tender-tools/tool-header';
import { loadToolPage, toolMetadata } from '@/lib/tenders/tool-page';

type Props = PageProps<'/[locale]/tenders/[id]/experts'>;

export function generateMetadata({ params }: Props): Promise<Metadata> {
  return toolMetadata(params, 'experts');
}

/** Legacy L-56: the positions the tender names and directory candidates for each. */
export default async function TenderExpertsPage({ params }: Props) {
  const { locale, tender } = await loadToolPage(params, 'experts');
  return (
    <ClientMessages locale={locale} namespaces={['webCompliance', 'webExperts', 'enums']}>
      <ToolHeader tender={tender} tool="experts" />
      <div className="bg-canvas flex-1">
        <Container className="@container py-6">
          <ExpertPositionsPanel tenderId={tender.id} />
        </Container>
      </div>
    </ClientMessages>
  );
}
