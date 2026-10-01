'use client';

import { ALERT_FREQUENCIES, type AlertFrequency, type SavedSearch } from '@pintell/contracts';
import {
  Badge,
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  IconTile,
  Input,
} from '@pintell/ui';
import {
  ArrowRightIcon,
  BellOffIcon,
  BellRingIcon,
  CalendarClockIcon,
  PencilIcon,
  SearchIcon,
  Trash2Icon,
  type LucideIcon,
} from 'lucide-react';
import { useLocale, useTimeZone, useTranslations } from 'next-intl';
import { useId, useState, type SyntheticEvent } from 'react';

import { NativeSelect } from '@/components/market/native-select';
import { Link } from '@/i18n/navigation';
import { useDeleteSavedSearch, useUpdateSavedSearch } from '@/lib/alerts/queries';
import { useApiErrorMessage } from '@/lib/api/browser';
import { formatInstant } from '@/lib/format/dates';
import { upstreamLabel } from '@/lib/i18n/upstream';
import { filtersHref } from '@/lib/tenders/filters';

import { summarizeFilters } from './saved-search-summary';

const FREQUENCY_ICON: Readonly<Record<AlertFrequency, LucideIcon>> = {
  instant: BellRingIcon,
  daily: CalendarClockIcon,
  weekly: CalendarClockIcon,
  off: BellOffIcon,
};

/** Filter labels shown before "+N more": enough to tell searches apart. */
const SUMMARY_SHOWN = 6;

/** The tender list for a saved filter set, as the list page reads it. */
export function savedSearchHref(search: SavedSearch): string {
  return filtersHref(search.filters);
}

function useSummary(search: SavedSearch) {
  const t = useTranslations('webAlerts.saved');
  const enums = useTranslations('enums');
  const locale = useLocale();
  return summarizeFilters(search.filters, {
    query: (text) => t('summaryQuery', { text }),
    source: (source) => enums(`sourceShort.${source}`),
    country: (country) => upstreamLabel(locale, 'country', country),
    category: (category) => enums(`category.${category}`),
    subcategory: (subcategory) => enums(`subcategory.${subcategory}`),
    stage: (stage) => enums(`stage.${stage}`),
  });
}

/** One saved search: what it covers, its alert cadence, its results, rename and delete. */
export function SavedSearchRow({ search }: { search: SavedSearch }) {
  const t = useTranslations('webAlerts.saved');
  const enums = useTranslations('enums.alertFrequency');
  const common = useTranslations('common.action');
  const locale = useLocale();
  const timeZone = useTimeZone() ?? 'Asia/Tashkent';
  const describe = useApiErrorMessage();
  const ids = useId();
  const update = useUpdateSavedSearch();
  const remove = useDeleteSavedSearch();
  const summary = useSummary(search);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(search.name);
  const [confirming, setConfirming] = useState(false);
  const error = update.error ?? remove.error;
  const FrequencyIcon = FREQUENCY_ICON[search.frequency];

  function rename(event: SyntheticEvent<HTMLFormElement>): void {
    event.preventDefault();
    const next = name.trim();
    if (next === '' || next === search.name) {
      setEditing(false);
      return;
    }
    update.mutate(
      { id: search.id, patch: { name: next } },
      {
        onSuccess: () => {
          setEditing(false);
        },
      },
    );
  }

  return (
    <li className="bg-card rounded-lg border">
      <div className="flex flex-col gap-3 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <IconTile variant="outline" size="default" className="text-muted-foreground">
            <SearchIcon aria-hidden="true" />
          </IconTile>
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            {editing ? (
              <form onSubmit={rename} className="flex flex-wrap gap-2">
                <Input
                  aria-label={t('nameLabel')}
                  value={name}
                  maxLength={120}
                  onChange={(event) => {
                    setName(event.target.value);
                  }}
                  className="h-9 max-w-sm"
                />
                <Button type="submit" size="sm" className="h-9" disabled={update.isPending}>
                  {common('save')}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-9"
                  onClick={() => {
                    setName(search.name);
                    setEditing(false);
                  }}
                >
                  {common('cancel')}
                </Button>
              </form>
            ) : (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h2 className="text-heading text-base font-semibold tracking-tight">
                  <Link
                    href={savedSearchHref(search)}
                    className="focus-visible:ring-ring rounded-sm underline-offset-2 outline-none hover:underline focus-visible:ring-2"
                  >
                    {search.name}
                  </Link>
                </h2>
                {search.newMatches > 0 ? (
                  <Badge variant="default" radius="full">
                    {t('newMatches', { count: search.newMatches })}
                  </Badge>
                ) : null}
              </div>
            )}
            <p className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              <span className="text-foreground inline-flex items-center gap-1.5 font-medium">
                <FrequencyIcon aria-hidden="true" className="size-3.5" />
                {enums(search.frequency)}
              </span>
              <span>
                {search.lastNotifiedAt === null
                  ? t('neverNotified')
                  : t('lastNotified', {
                      date: formatInstant(search.lastNotifiedAt, locale, timeZone).date,
                    })}
              </span>
            </p>
            <ul aria-label={t('covers')} className="flex flex-wrap gap-1.5 pt-1">
              {summary.length === 0 ? (
                <li>
                  <Badge variant="outline">{t('allTenders')}</Badge>
                </li>
              ) : (
                summary.slice(0, SUMMARY_SHOWN).map((item) => (
                  <li key={item.key}>
                    <Badge variant="outline" className="text-foreground">
                      {item.label}
                    </Badge>
                  </li>
                ))
              )}
              {summary.length > SUMMARY_SHOWN ? (
                <li className="text-muted-foreground self-center text-xs">
                  {t('moreFilters', { count: summary.length - SUMMARY_SHOWN })}
                </li>
              ) : null}
            </ul>
          </div>
        </div>
        {error === null ? null : (
          <p role="alert" className="text-destructive-foreground text-sm">
            {describe(error)}
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t px-4 py-3 sm:px-5">
        <Button asChild variant="outline" size="sm" className="max-sm:h-11">
          <Link href={savedSearchHref(search)}>
            {t('open')}
            <ArrowRightIcon aria-hidden="true" />
          </Link>
        </Button>
        <div className="flex items-center gap-2">
          <label htmlFor={`${ids}-frequency`} className="text-muted-foreground text-xs font-medium">
            {t('frequency')}
          </label>
          <NativeSelect
            id={`${ids}-frequency`}
            value={search.frequency}
            disabled={update.isPending}
            onChange={(event) => {
              const frequency = ALERT_FREQUENCIES.find((value) => value === event.target.value);
              if (frequency !== undefined) {
                update.mutate({ id: search.id, patch: { frequency } });
              }
            }}
            className="h-9 text-xs sm:h-8"
          >
            {ALERT_FREQUENCIES.map((value) => (
              <option key={value} value={value}>
                {enums(value)}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="flex gap-1 sm:ml-auto">
          <Button
            size="sm"
            variant="ghost"
            className="max-sm:h-11"
            onClick={() => {
              setEditing(true);
            }}
          >
            <PencilIcon aria-hidden="true" />
            {t('rename')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="text-destructive-foreground max-sm:h-11"
            onClick={() => {
              setConfirming(true);
            }}
          >
            <Trash2Icon aria-hidden="true" />
            {common('delete')}
          </Button>
        </div>
      </div>
      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent closeLabel={common('close')}>
          <DialogHeader>
            <DialogTitle>{t('deleteTitle')}</DialogTitle>
            <DialogDescription>{t('deleteBody', { name: search.name })}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">{common('cancel')}</Button>
            </DialogClose>
            <Button
              variant="destructive"
              disabled={remove.isPending}
              onClick={() => {
                remove.mutate(search.id, {
                  onSuccess: () => {
                    setConfirming(false);
                  },
                });
              }}
            >
              {common('delete')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </li>
  );
}
