'use client';

import {
  Alert,
  AlertDescription,
  AlertTitle,
  Avatar,
  AvatarFallback,
  AvatarImage,
  Button,
} from '@pintell/ui';
import { CircleCheckIcon, LoaderCircleIcon, TriangleAlertIcon } from 'lucide-react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';

import { useErrorText } from '@/components/feedback/use-feedback';

import type { DuplicateCheck, ExpertMatch } from './use-duplicate-check';

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter((part) => part !== '')
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
}

function MatchList({ matches }: { matches: readonly ExpertMatch[] }) {
  const t = useTranslations('consoleExpertForm.duplicate');
  const locale = useLocale();
  const list = new Intl.ListFormat(locale, { type: 'conjunction' });
  return (
    <Alert variant="destructive" role="alert">
      <TriangleAlertIcon aria-hidden="true" />
      <AlertTitle className="line-clamp-none">{t('title', { count: matches.length })}</AlertTitle>
      <AlertDescription>
        <p>{t('description')}</p>
        <ul className="bg-background mt-1 flex w-full flex-col divide-y rounded-md border">
          {matches.map(({ expert, matchedOn }) => (
            <li key={expert.id} className="flex flex-wrap items-center gap-3 p-2">
              <Avatar className="size-9">
                {expert.photoUrl === null ? null : <AvatarImage src={expert.photoUrl} alt="" />}
                <AvatarFallback>{initials(expert.fullName)}</AvatarFallback>
              </Avatar>
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="text-foreground font-semibold">{expert.fullName}</span>
                <span className="text-xs">{expert.category?.name ?? t('noCategory')}</span>
                {expert.briefInfo === null ? null : (
                  <span className="line-clamp-1 text-xs">{expert.briefInfo}</span>
                )}
                <span className="text-destructive text-xs">
                  {t('matchedOn', {
                    fields: list.format(
                      matchedOn.map((field) =>
                        field === 'name' ? t('matchName') : t('matchLinkedin'),
                      ),
                    ),
                  })}
                </span>
              </div>
              <Button asChild variant="outline" size="sm">
                <Link href={`/experts/${encodeURIComponent(expert.id)}`}>{t('open')}</Link>
              </Button>
            </li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  );
}

/**
 * The duplicate check under the name and LinkedIn fields: "checking…", "no duplicate
 * found", the existing profiles that block saving, or a failed check with a retry.
 */
export function DuplicateStatus({ check }: { check: DuplicateCheck }) {
  const t = useTranslations('consoleExpertForm.duplicate');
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
          <p className="text-success-foreground flex items-center gap-1.5 text-xs">
            <CircleCheckIcon className="size-3.5" aria-hidden="true" />
            {t('clear')}
          </p>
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
        return <MatchList matches={check.matches} />;
    }
  }

  return (
    <div aria-live="polite" className="empty:hidden sm:col-span-2">
      {content()}
    </div>
  );
}
