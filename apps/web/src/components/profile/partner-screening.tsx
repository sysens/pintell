'use client';

import {
  MAX_SCREENED_NAMES,
  type NameSanction,
  type NameScreening,
  nameScreeningInputSchema,
  type ScreenedName,
} from '@pintell/contracts';
import { Button, cn, Label, Textarea } from '@pintell/ui';
import { useMutation } from '@tanstack/react-query';
import { ExternalLinkIcon, ShieldAlertIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { type ReactNode, type SubmitEvent, useId, useState } from 'react';

import { PanelState } from '@/components/compliance/panel-state';
import { DetailSection } from '@/components/market/detail-section';
import { useApiClient, useApiErrorMessage } from '@/lib/api/browser';
import { formatCalendarDate } from '@/lib/format/dates';
import { usePartnerScreening } from '@/lib/profile/queries';

const COLUMNS = ['name', 'match', 'listed', 'list', 'period', 'link'] as const;
type Column = (typeof COLUMNS)[number];

/** Name, match, listed firm, list, since or until, source: the columns once the panel is wide. */
const ROW =
  'grid gap-x-4 gap-y-1 px-4 py-3 text-sm @3xl:grid-cols-[minmax(0,11rem)_minmax(0,10rem)_minmax(0,1fr)_7rem_minmax(0,9rem)_6.5rem]';

function MatchRow({ name, match }: { name: string; match: NameSanction }) {
  const t = useTranslations('webProfile.partnerScreening');
  const locale = useLocale();
  const cell = (column: Column, value: ReactNode, className?: string) => (
    <div className={cn('min-w-0 break-words', className)}>
      <span className="text-muted-foreground text-xs @3xl:sr-only">{t(`columns.${column}`)}: </span>
      {value}
    </div>
  );
  const date = (value: string | null) => (value === null ? '—' : formatCalendarDate(value, locale));
  const period =
    match.until === null
      ? t('periodOpen', { from: date(match.from) })
      : t('period', { from: date(match.from), until: date(match.until) });
  const notes = [
    match.activeToday ? t('active') : t('ended'),
    match.sameCountry === false ? t('otherCountry') : null,
  ].filter((note): note is string => note !== null);
  return (
    <li className={ROW}>
      {cell('name', <span className="font-medium">{name}</span>)}
      {cell(
        'match',
        <span
          className={cn(
            'label-mono inline-flex items-center gap-2',
            match.match === 'exact' ? 'text-heading' : 'text-warning-foreground',
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              'size-2 shrink-0',
              match.match === 'exact' && match.activeToday ? 'bg-destructive' : 'bg-warning',
            )}
          />
          {match.match === 'exact' ? t('exact') : t('similar')}
        </span>,
      )}
      {cell(
        'listed',
        <span className="flex flex-col gap-0.5">
          <span className="text-heading font-semibold">{match.listed}</span>
          <span className="text-muted-foreground text-xs">
            {[match.country, match.practice, ...notes].filter(Boolean).join(' · ')}
          </span>
        </span>,
      )}
      {cell(
        'list',
        // "World Bank · World Bank" says one thing twice.
        [...new Set([t('list', { source: match.source }), match.sanctionedBy])]
          .filter(Boolean)
          .join(' · '),
      )}
      {cell('period', period, 'tabular-nums')}
      {cell(
        'link',
        <a
          href={match.url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-foreground focus-visible:ring-ring inline-flex min-h-11 items-center gap-1 rounded-sm text-xs font-medium underline underline-offset-4 outline-none focus-visible:ring-2 sm:min-h-0"
        >
          {t('open')}
          <ExternalLinkIcon aria-hidden="true" className="size-3" />
        </a>,
      )}
    </li>
  );
}

/** One screened name: a row per listing it matched, or one row saying it is clear or too short. */
function NameRows({ screened }: { screened: ScreenedName }) {
  const t = useTranslations('webProfile.partnerScreening');
  if (screened.matches.length > 0) {
    return screened.matches.map((match) => (
      <MatchRow
        key={`${match.source}-${match.listed}-${match.from ?? ''}`}
        name={screened.name}
        match={match}
      />
    ));
  }
  return (
    <li className={ROW}>
      <span className="font-medium break-words">{screened.name}</span>
      <span className="label-mono text-muted-foreground @3xl:col-span-5">
        {screened.screened ? t('none') : t('tooShort')}
      </span>
    </li>
  );
}

/** A screening's rows under their column titles, or why nobody was screened. */
export function ScreeningResult({ result }: { result: NameScreening }) {
  const t = useTranslations('webProfile.partnerScreening');
  const enums = useTranslations('enums');
  const locale = useLocale();
  if (result.state === 'not_checked') {
    return (
      <p role="status" className="text-warning-foreground px-4 py-3 text-sm font-medium">
        {t('notChecked', { reason: enums(`radarReason.${result.reason}`) })}
      </p>
    );
  }
  return (
    <div className="@container flex flex-col">
      <div
        aria-hidden="true"
        className={cn(ROW, 'label-mono text-muted-foreground hidden border-b py-2 @3xl:grid')}
      >
        {COLUMNS.map((column) => (
          <span key={column}>{t(`columns.${column}`)}</span>
        ))}
      </div>
      <ul className="divide-y">
        {result.names.map((screened, index) => (
          <NameRows key={`${screened.name}-${String(index)}`} screened={screened} />
        ))}
      </ul>
      <p className="text-muted-foreground border-t px-4 py-2 text-xs">
        {t('asOf', { date: formatCalendarDate(result.checkedAt.slice(0, 10), locale) })}
      </p>
    </div>
  );
}

function namesOf(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');
}

/**
 * Partners and competitors against the debarment lists (docs/RADAR.md): the
 * saved JV partners as they stand, and any names the member types. A similar
 * name always reads as a question for a person, never as a debarment.
 */
export function PartnerScreening() {
  const t = useTranslations('webProfile.partnerScreening');
  const api = useApiClient();
  const describe = useApiErrorMessage();
  const saved = usePartnerScreening();
  const fieldId = useId();
  const [text, setText] = useState('');
  const [invalid, setInvalid] = useState(false);
  const screen = useMutation({
    mutationFn: (names: string[]) => api.organization.partners.screen(names),
  });
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = nameScreeningInputSchema.safeParse({ names: namesOf(text) });
    setInvalid(!parsed.success);
    if (parsed.success) {
      screen.mutate(parsed.data.names);
    }
  };
  return (
    <DetailSection
      id="partner-screening"
      title={t('title')}
      description={t('lead')}
      icon={<ShieldAlertIcon aria-hidden="true" />}
      flush
    >
      <section aria-labelledby={`${fieldId}-saved`} className="flex flex-col">
        <h3 id={`${fieldId}-saved`} className="label-mono text-heading px-4 pt-3.5 pb-2">
          {t('saved')}
        </h3>
        <div className="border-t">
          <PanelState
            data={saved.data}
            error={saved.error}
            onRetry={() => void saved.refetch()}
            rows={1}
          >
            {(result) =>
              result.state === 'ready' && result.names.length === 0 ? (
                <p className="text-muted-foreground px-4 py-3 text-sm">{t('savedEmpty')}</p>
              ) : (
                <ScreeningResult result={result} />
              )
            }
          </PanelState>
        </div>
      </section>
      <section aria-labelledby={`${fieldId}-typed`} className="flex flex-col border-t">
        <h3 id={`${fieldId}-typed`} className="label-mono text-heading px-4 pt-3.5 pb-2">
          {t('typed')}
        </h3>
        <form onSubmit={submit} className="flex flex-col gap-2 px-4 pb-3.5" noValidate>
          <Label htmlFor={fieldId}>{t('label', { max: MAX_SCREENED_NAMES })}</Label>
          <Textarea
            id={fieldId}
            rows={4}
            value={text}
            aria-invalid={invalid}
            aria-describedby={invalid ? `${fieldId}-error` : undefined}
            onChange={(event) => {
              setText(event.target.value);
            }}
          />
          {invalid ? (
            <p id={`${fieldId}-error`} role="alert" className="text-destructive text-xs">
              {t('invalid', { max: MAX_SCREENED_NAMES })}
            </p>
          ) : null}
          <Button
            type="submit"
            variant="outline"
            size="sm"
            className="self-start max-sm:h-11"
            disabled={screen.isPending}
          >
            {screen.isPending ? t('checking') : t('submit')}
          </Button>
          {screen.error === null ? null : (
            <p role="alert" className="text-destructive text-xs">
              {describe(screen.error)}
            </p>
          )}
        </form>
        {screen.data === undefined ? null : (
          <div aria-live="polite" className="border-t">
            <ScreeningResult result={screen.data} />
          </div>
        )}
      </section>
      <p className="text-muted-foreground border-t px-4 py-3 text-xs leading-relaxed">
        {t('note')}
      </p>
    </DetailSection>
  );
}
