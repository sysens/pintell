'use client';

import { Alert, AlertDescription, AlertTitle, Button, cn } from '@pintell/ui';
import {
  CircleCheckIcon,
  ExternalLinkIcon,
  LoaderCircleIcon,
  TriangleAlertIcon,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { useErrorText } from '@/components/feedback/use-feedback';
import { noticeInspectorHref } from '@/features/content-shared/links';

import type { DuplicateCheck, NoticeMatch } from './use-duplicate-check';

function Candidate({ id }: { id: string | null }) {
  const t = useTranslations('consoleNoticeForm.duplicate');
  if (id === null) {
    return null;
  }
  return (
    <p className="text-muted-foreground text-xs">
      {t.rich('candidate', {
        id,
        code: (chunks) => <span className="text-foreground font-mono">{chunks}</span>,
      })}
    </p>
  );
}

function MatchList({ matches, blocking }: { matches: readonly NoticeMatch[]; blocking: boolean }) {
  const t = useTranslations('consoleNoticeForm.duplicate');
  const tSource = useTranslations('enums.sourceShort');
  const tShared = useTranslations('consolePipeline.shared');
  const locale = useLocale();
  const list = new Intl.ListFormat(locale, { type: 'conjunction' });
  return (
    <Alert variant={blocking ? 'destructive' : 'warning'} role={blocking ? 'alert' : 'status'}>
      <TriangleAlertIcon aria-hidden="true" />
      <AlertTitle className="line-clamp-none">
        {blocking ? t('blockingTitle') : t('warningTitle', { count: matches.length })}
      </AlertTitle>
      <AlertDescription>
        <p>{blocking ? t('blockingDescription') : t('warningDescription')}</p>
        <ul className="bg-background mt-1 flex w-full flex-col divide-y rounded-md border">
          {matches.map(({ notice, matchedOn }) => (
            <li key={notice.id} className="flex flex-wrap items-center gap-3 p-2">
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="text-foreground line-clamp-2 font-semibold">
                  {notice.title === '' ? notice.id : notice.title}
                </span>
                <span className="text-xs">
                  <span className="font-mono">{notice.id}</span>
                  {' · '}
                  {notice.source === 'other' && notice.funderName !== null
                    ? notice.funderName
                    : tSource(notice.source)}
                </span>
                <span className="text-xs">
                  {t('matchedOn', {
                    fields: list.format(matchedOn.map((field) => t(`match.${field}`))),
                  })}
                </span>
              </div>
              {/* A new tab keeps what has been typed here. */}
              <Button asChild variant="outline" size="sm">
                <a href={noticeInspectorHref(notice.id)} target="_blank" rel="noopener noreferrer">
                  {t('open')}
                  <ExternalLinkIcon aria-hidden="true" />
                  <span className="sr-only">{tShared('newTab')}</span>
                </a>
              </Button>
            </li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  );
}

/**
 * The duplicate check under the title and bank number: "checking…", "no duplicate", the
 * notice holding the same id (saving blocked), similar notices (a warning only), or a
 * failed check with a retry. The id the notice will be saved under is shown when known.
 */
export function DuplicateStatus({
  check,
  className,
}: {
  check: DuplicateCheck;
  className?: string;
}) {
  const t = useTranslations('consoleNoticeForm.duplicate');
  const errorText = useErrorText();

  function content() {
    switch (check.status) {
      case 'idle':
        return null;
      case 'checking':
        return (
          <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
            <LoaderCircleIcon className="size-3.5 animate-spin" aria-hidden="true" />
            {t('checking')}
          </p>
        );
      case 'clear':
        return (
          <div className="flex flex-col gap-1">
            <p className="text-success-foreground flex items-center gap-1.5 text-xs">
              <CircleCheckIcon className="size-3.5" aria-hidden="true" />
              {t('clear')}
            </p>
            <Candidate id={check.candidateId} />
          </div>
        );
      case 'failed':
        return (
          <Alert variant="warning">
            <TriangleAlertIcon aria-hidden="true" />
            <AlertDescription>
              <p>
                {t('failed')} {errorText(check.error).message}
              </p>
              <Button
                type="button"
                variant="link"
                size="sm"
                className="h-auto px-0"
                onClick={check.retry}
              >
                {t('retry')}
              </Button>
            </AlertDescription>
          </Alert>
        );
      case 'found':
        return (
          <div className="flex flex-col gap-2">
            <MatchList matches={check.matches} blocking={check.blocking} />
            <Candidate id={check.candidateId} />
          </div>
        );
    }
  }

  return (
    <div aria-live="polite" className={cn('empty:hidden', className)}>
      {content()}
    </div>
  );
}
