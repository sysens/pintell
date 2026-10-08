import { Button } from '@pintell/ui';
import { MailIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { CopyValue } from './copy-value';

/**
 * Responding by e-mail: the address, selectable and copyable, and a
 * pre-addressed message. The portal channel is `NoticeLinks`.
 */
export function EmailAction({ email, title }: { email: string; title: string }) {
  const t = useTranslations('webTenders.apply');
  const subject = encodeURIComponent(t('mailSubject', { title }));
  return (
    <div className="flex w-full flex-col gap-2 sm:w-auto sm:items-end">
      <Button asChild className="max-sm:h-11 max-sm:w-full">
        <a href={`mailto:${email}?subject=${subject}`}>
          <MailIcon aria-hidden="true" />
          {t('email')}
        </a>
      </Button>
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:justify-end">
        <span className="text-muted-foreground shrink-0">{t('emailLabel')}</span>
        <span className="text-heading min-w-0 font-semibold break-all select-all">{email}</span>
        <CopyValue
          value={email}
          labels={{ copy: t('copyEmail'), copied: t('copied'), failed: t('copyFailed') }}
        />
      </div>
    </div>
  );
}
