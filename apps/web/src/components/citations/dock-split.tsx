'use client';

import { useTranslations } from 'next-intl';
import { useEffect, type ReactNode } from 'react';

import { SplitLayout } from '@/components/split/split-layout';
import { usePathname } from '@/i18n/navigation';
import { useCitationDock } from '@/lib/citations/dock-store';

import { CitationDock } from './citation-dock';

/** A page with the citation dock beside it; changing page closes the dock. */
export function DockSplit({ children }: { children: ReactNode }) {
  const t = useTranslations('webChat.dock');
  const pathname = usePathname();
  const open = useCitationDock((state) => state.open);
  const width = useCitationDock((state) => state.width);
  const close = useCitationDock((state) => state.close);
  const setWidth = useCitationDock((state) => state.setWidth);
  const syncPath = useCitationDock((state) => state.syncPath);

  useEffect(() => {
    syncPath(pathname);
  }, [pathname, syncPath]);

  useEffect(() => close, [close]);

  return (
    <SplitLayout
      main={children}
      pane={open === null ? null : <CitationDock cited={open} />}
      paneId="citation-dock"
      paneTitle={open === null ? t('title') : open.title}
      width={width}
      onWidthChange={setWidth}
      onClose={close}
      labels={{ close: t('close'), resize: t('resize') }}
    />
  );
}
