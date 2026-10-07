import type { Metadata } from 'next';

import { ComplianceWorkspace } from '@/components/compliance/compliance-workspace';
import { ClientMessages } from '@/components/member/client-messages';
import { ToolHeader } from '@/components/tender-tools/tool-header';
import { loadToolPage, toolMetadata } from '@/lib/tenders/tool-page';

type Props = PageProps<'/[locale]/tenders/[id]/compliance'>;

export function generateMetadata({ params }: Props): Promise<Metadata> {
  return toolMetadata(params, 'compliance');
}

/** Legacy L-58: requirements, verdicts, declarations, uploads and the docked source. */
export default async function CompliancePage({ params }: Props) {
  const { locale, tender } = await loadToolPage(params, 'compliance');
  return (
    <ClientMessages
      locale={locale}
      namespaces={['webCompliance', 'webExperts', 'webChat', 'enums', 'countries']}
    >
      <ToolHeader tender={tender} tool="compliance" />
      <div className="bg-canvas flex flex-1 flex-col">
        <ComplianceWorkspace
          tenderId={tender.id}
          title={tender.title}
          reference={tender.referenceNo}
        />
      </div>
    </ClientMessages>
  );
}
