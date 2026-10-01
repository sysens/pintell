import { MailIcon } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { TorLetterDialog } from '@/components/compliance/tor-letter-dialog';
import { Container } from '@/components/layout/container';
import { ClientMessages } from '@/components/member/client-messages';
import { PanelFrame } from '@/components/tender-detail/panel-frame';
import { ToolHeader } from '@/components/tender-tools/tool-header';
import { loadToolPage, toolMetadata } from '@/lib/tenders/tool-page';

type Props = PageProps<'/[locale]/tenders/[id]/tor-letter'>;

export function generateMetadata({ params }: Props): Promise<Metadata> {
  return toolMetadata(params, 'tor-letter');
}

/** Drafts a letter asking the borrower for the Terms of Reference, from the notice's own facts. */
export default async function TorLetterPage({ params }: Props) {
  const { locale, tender } = await loadToolPage(params, 'tor-letter');
  const t = await getTranslations({ locale, namespace: 'webCompliance.torLetter' });
  return (
    <ClientMessages locale={locale} namespaces={['webCompliance', 'enums']}>
      <ToolHeader tender={tender} tool="tor-letter" />
      <div className="bg-canvas flex-1">
        <Container className="py-6">
          <PanelFrame
            title={t('title')}
            icon={<MailIcon aria-hidden="true" />}
            className="max-w-3xl"
            footer={t('disclaimer')}
            panelClassName="flex flex-col items-start gap-4"
          >
            <p className="text-sm leading-relaxed">{t('pageLead')}</p>
            <TorLetterDialog tenderId={tender.id} />
          </PanelFrame>
        </Container>
      </div>
    </ClientMessages>
  );
}
