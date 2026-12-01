import { RadarIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { PanelFrame } from '@/components/tender-detail/panel-frame';
import { RadarContent, RadarProvenance } from '@/components/tender-detail/radar-block';
import type { RadarView } from '@/lib/tenders/radar-view';

/**
 * A project's risk radar on its page: the buyer's procurement record and the
 * project's health, the checks every notice of the project shares
 * (docs/RADAR.md). The project page is members-only already.
 */
export function ProjectRadarPanel({ view }: { view: RadarView }) {
  const t = useTranslations('webTenders.radar');
  return (
    <PanelFrame
      id="project-radar"
      title={t('title')}
      icon={<RadarIcon aria-hidden="true" />}
      description={t('projectDescription')}
      flush
      footer={view.state === 'ready' ? <RadarProvenance view={view} /> : undefined}
    >
      <RadarContent view={view} pending={t('projectPending')} />
    </PanelFrame>
  );
}
