'use client';

import { Button, cn } from '@pintell/ui';
import { ChevronDownIcon, SearchIcon, SlidersHorizontalIcon } from 'lucide-react';
import { useId, useState, type SubmitEvent } from 'react';

import {
  countAdvancedFilters,
  EMPTY_ADVANCED,
  hasAdvancedFilters,
  readAdvancedForm,
  type AdvancedError,
} from '@/lib/tenders/advanced-form';
import { fixedByMode, picksFromQuery } from '@/lib/tenders/advanced-picks';
import { tendersHref, type TenderQuery } from '@/lib/tenders/filters';

import { AdvancedFields, type AdvancedFieldLabels, type AdvancedOptions } from './advanced-fields';
import { AdvancedMoreFields, type AdvancedMoreLabels } from './advanced-more-fields';
import { useTenderListNavigation } from './list-navigation';

export interface AdvancedFilterLabels extends AdvancedMoreLabels {
  toggle: string;
  hide: string;
  apply: string;
  reset: string;
  errors: Readonly<Record<AdvancedError, string>>;
  fields: AdvancedFieldLabels;
}

interface PanelProps {
  labels: AdvancedFilterLabels;
  options: AdvancedOptions;
}

/**
 * The panel's form. Choices are staged here and applied together by
 * "Search"; "Reset all" clears every filter the panel shows at once.
 */
function AdvancedForm({ query, labels, options }: PanelProps & { query: TenderQuery }) {
  const { apply } = useTenderListNavigation();
  const [picks, setPicks] = useState(() => picksFromQuery(query));
  const [error, setError] = useState<AdvancedError | null>(null);
  const id = useId();
  const errorId = `${id}-error`;
  const describedBy = error === null ? undefined : errorId;

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = readAdvancedForm(new FormData(event.currentTarget), picks);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError(null);
    apply(result.patch);
  }

  return (
    <form
      onSubmit={submit}
      className="bg-card flex flex-col gap-5 rounded-xl border p-4 sm:p-5"
      aria-label={labels.toggle}
    >
      <AdvancedFields
        id={id}
        query={query}
        picks={picks}
        setPicks={setPicks}
        options={options}
        labels={labels.fields}
        fixed={fixedByMode(query)}
        describedBy={describedBy}
      />
      <AdvancedMoreFields id={id} query={query} labels={labels} describedBy={describedBy} />
      {error === null ? null : (
        <p id={errorId} role="alert" className="text-destructive text-sm">
          {labels.errors[error]}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2 border-t pt-4">
        <Button type="submit" className="max-sm:h-11 max-sm:flex-1">
          <SearchIcon aria-hidden="true" />
          {labels.apply}
        </Button>
        <Button
          type="reset"
          variant="outline"
          className="max-sm:h-11 max-sm:flex-1"
          onClick={() => {
            setError(null);
            setPicks(picksFromQuery({ ...query, ...EMPTY_ADVANCED }));
            apply({ ...EMPTY_ADVANCED });
          }}
        >
          {labels.reset}
        </Button>
      </div>
    </form>
  );
}

/**
 * "Advanced filters": a toggle over a panel that slides open (height and
 * opacity; instant under reduced motion). It starts open when a filter only
 * the panel sets is active. The panel writes the same URL parameters as the
 * facet sidebar, and its form is rebuilt from the URL after every change, so
 * the two never disagree.
 */
export function AdvancedFilters({ labels, options }: PanelProps) {
  const { query } = useTenderListNavigation();
  const [open, setOpen] = useState(() => hasAdvancedFilters(query));
  const id = useId();
  const panelId = `${id}-panel`;
  const active = countAdvancedFilters(query);
  return (
    <div className="flex flex-col">
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          setOpen((value) => !value);
        }}
        className="w-fit max-sm:h-11"
      >
        <SlidersHorizontalIcon aria-hidden="true" />
        {open ? labels.hide : labels.toggle}
        {active > 0 ? (
          <span className="bg-primary text-primary-foreground inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[0.6875rem] font-semibold tabular-nums">
            {active}
          </span>
        ) : null}
        <ChevronDownIcon
          aria-hidden="true"
          className={cn(
            'transition-transform duration-200 motion-reduce:transition-none',
            open && 'rotate-180',
          )}
        />
      </Button>
      <div
        id={panelId}
        inert={!open}
        data-state={open ? 'open' : 'closed'}
        className={cn(
          'grid transition-[grid-template-rows,opacity,margin-top] duration-250 ease-out motion-reduce:transition-none',
          open ? 'mt-3 grid-rows-[1fr] opacity-100' : 'mt-0 grid-rows-[0fr] opacity-0',
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <AdvancedForm key={tendersHref(query)} query={query} labels={labels} options={options} />
        </div>
      </div>
    </div>
  );
}
