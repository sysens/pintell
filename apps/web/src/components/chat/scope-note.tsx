'use client';

import { FileSearchIcon, XIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Link } from '@/i18n/navigation';
import { routes } from '@/lib/routes';

/** A new thread limited to one tender (from the tender page's launcher), and the way out of that scope. */
export function ScopeNote({ noticeId }: { noticeId: string }) {
  const t = useTranslations('webChat.scope');
  return (
    <p className="bg-muted/50 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border px-3 py-2 text-xs">
      <FileSearchIcon aria-hidden="true" className="text-muted-foreground size-3.5" />
      <span className="text-foreground">
        {t('label')}{' '}
        <Link
          href={routes.tenderById(noticeId)}
          className="font-semibold tabular-nums underline underline-offset-2"
        >
          {noticeId}
        </Link>
      </span>
      <Link
        href={routes.chat}
        className="text-muted-foreground hover:text-foreground ml-auto inline-flex min-h-8 items-center gap-1 underline-offset-2 hover:underline"
      >
        <XIcon aria-hidden="true" className="size-3.5" />
        {t('clear')}
      </Link>
    </p>
  );
}
