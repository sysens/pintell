'use client';

import type { ConsoleNoticeDetail } from '@pintell/contracts';
import { SafeHtml, Tabs, TabsContent, TabsList, TabsTrigger } from '@pintell/ui';
import { useTranslations } from 'next-intl';

import { SectionCard } from '@/components/data/section-card';

export const BODY_VIEWS = ['sanitized', 'raw', 'rendered'] as const;
export type BodyView = (typeof BODY_VIEWS)[number];

const PRE =
  'bg-muted max-h-[32rem] overflow-auto rounded-md border p-3 font-mono text-xs leading-relaxed break-words whitespace-pre-wrap';

/**
 * The notice body three ways. Raw is the untrusted upstream HTML and sanitised is the
 * stored result, both shown as escaped source text (React text children, never markup);
 * rendered is the sanitised HTML through SafeHtml's allow-list.
 */
export function NoticeBody({
  notice,
  view,
  onViewChange,
}: {
  notice: Pick<ConsoleNoticeDetail, 'bodyRaw' | 'bodySanitized' | 'rawChars' | 'sanitizedChars'>;
  view: BodyView;
  onViewChange: (view: BodyView) => void;
}) {
  const t = useTranslations('consolePipeline.notices.body');
  const { bodyRaw, bodySanitized } = notice;
  const empty = <p className="text-muted-foreground text-sm">{t('empty')}</p>;

  return (
    <SectionCard title={t('title')} description={t('description')}>
      <Tabs
        value={view}
        onValueChange={(next) => {
          const chosen = BODY_VIEWS.find((item) => item === next);
          if (chosen !== undefined) {
            onViewChange(chosen);
          }
        }}
      >
        <TabsList aria-label={t('views')}>
          <TabsTrigger value="sanitized">{t('sanitized')}</TabsTrigger>
          <TabsTrigger value="raw">{t('raw')}</TabsTrigger>
          <TabsTrigger value="rendered">{t('rendered')}</TabsTrigger>
        </TabsList>
        <TabsContent value="sanitized" className="flex flex-col gap-2">
          <p className="text-muted-foreground text-xs">
            {t('sanitizedHint')} {t('chars', { count: notice.sanitizedChars })}
          </p>
          {bodySanitized === '' ? empty : <pre className={PRE}>{bodySanitized}</pre>}
        </TabsContent>
        <TabsContent value="raw" className="flex flex-col gap-2">
          <p className="text-muted-foreground text-xs">
            {t('rawHint')} {t('chars', { count: notice.rawChars })}
          </p>
          {bodyRaw === '' ? empty : <pre className={PRE}>{bodyRaw}</pre>}
        </TabsContent>
        <TabsContent value="rendered" className="flex flex-col gap-2">
          <p className="text-muted-foreground text-xs">
            {t('renderedHint')} {t('chars', { count: notice.sanitizedChars })}
          </p>
          <SafeHtml
            html={bodySanitized}
            empty={empty}
            className="max-h-[40rem] overflow-auto rounded-md border p-4"
          />
        </TabsContent>
      </Tabs>
    </SectionCard>
  );
}
