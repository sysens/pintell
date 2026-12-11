'use client';

import {
  noticeSourceSchema,
  RADAR_LEVEL_FILTERS,
  radarLevelFilterSchema,
  type RadarLevelFilter,
  sectorSchema,
  tenderCategorySchema,
  tenderEligibilitySchema,
  tenderStatusSchema,
  TENDER_ELIGIBILITIES,
  type TenderEligibility,
} from '@pintell/contracts';
import {
  Label,
  MultiSelectField,
  RadioGroup,
  RadioGroupItem,
  type MultiSelectGroup,
  type MultiSelectMatch,
  type MultiSelectOption,
} from '@pintell/ui';
import {
  ActivityIcon,
  Building2Icon,
  LandmarkIcon,
  LanguagesIcon,
  LayersIcon,
  MapPinIcon,
  ShapesIcon,
} from 'lucide-react';
import { useLocale } from 'next-intl';
import type { Dispatch, SetStateAction } from 'react';

import { formatNumber } from '@/lib/format/numbers';
import {
  locationValues,
  withLocations,
  type AdvancedPicks,
  type ModeFixedField,
} from '@/lib/tenders/advanced-picks';
import { validValues } from '@/lib/tenders/facets';
import type { TenderQuery } from '@/lib/tenders/filters';

import { AuthorityField, type AuthorityFieldLabels } from './authority-field';
import { BudgetField, type BudgetFieldLabels } from './budget-field';
import { DateField } from './date-field';

type FieldName =
  | 'locations'
  | 'sectors'
  | 'categories'
  | 'sources'
  | 'statuses'
  | 'authorities'
  | 'eligibility'
  | 'radar'
  | 'modifiedFrom'
  | 'publishedFrom'
  | 'publishedTo'
  | 'languages'
  | 'budget';

export interface AdvancedFieldLabels {
  names: Readonly<Record<FieldName, string>>;
  /** `any` is the trigger text while nothing is chosen. */
  picker: { any: string; search: string; empty: string; clear: string };
  match: MultiSelectMatch['labels'];
  groups: { regions: string; countries: string };
  eligibilities: Readonly<Record<'any' | TenderEligibility, string>>;
  radarLevels: Readonly<Record<'any' | RadarLevelFilter, string>>;
  budget: BudgetFieldLabels;
  authorities: AuthorityFieldLabels;
}

/** The choices of each picker, labelled and counted on the server. */
export interface AdvancedOptions {
  regions: readonly MultiSelectOption[];
  countries: readonly MultiSelectOption[];
  sectors: readonly MultiSelectOption[];
  categories: readonly MultiSelectOption[];
  sources: readonly MultiSelectOption[];
  statuses: readonly MultiSelectGroup[];
  languages: readonly MultiSelectOption[];
}

/**
 * The panel's fields in two columns (one on phones), in the order
 * established tender portals list them. The pickers stage their choices in `picks`;
 * the dates are native inputs the form reads on "Search". Fields the current
 * list mode fixes are left out.
 */
export function AdvancedFields({
  id,
  query,
  picks,
  setPicks,
  options,
  labels,
  fixed,
  describedBy,
}: {
  id: string;
  query: TenderQuery;
  picks: AdvancedPicks;
  setPicks: Dispatch<SetStateAction<AdvancedPicks>>;
  options: AdvancedOptions;
  labels: AdvancedFieldLabels;
  fixed: ReadonlySet<ModeFixedField>;
  describedBy: string | undefined;
}) {
  const locale = useLocale();
  const update = (patch: Partial<AdvancedPicks>) => {
    setPicks((current) => ({ ...current, ...patch }));
  };
  const shared = {
    placeholder: labels.picker.any,
    labels: {
      search: labels.picker.search,
      empty: labels.picker.empty,
      clear: labels.picker.clear,
    },
    formatCount: (count: number) => formatNumber(count, locale),
  };
  const locations: MultiSelectGroup[] = [
    ...(fixed.has('regions') || options.regions.length === 0
      ? []
      : [{ heading: labels.groups.regions, options: options.regions }]),
    { heading: labels.groups.countries, options: options.countries },
  ];
  const date = (name: 'modifiedFrom' | 'publishedFrom' | 'publishedTo') => (
    <DateField
      id={`${id}-${name}`}
      name={name}
      label={labels.names[name]}
      defaultValue={query[name]}
      describedBy={describedBy}
    />
  );
  return (
    <div className="grid gap-x-5 gap-y-4 md:grid-cols-2">
      <MultiSelectField
        {...shared}
        label={labels.names.locations}
        icon={<MapPinIcon />}
        groups={locations}
        selected={fixed.has('regions') ? picks.country : locationValues(picks)}
        onSelectedChange={(values) => {
          setPicks((current) => withLocations(current, values));
        }}
        match={{
          value: picks.countryMatch ?? 'any',
          onValueChange: (countryMatch) => {
            update({ countryMatch });
          },
          labels: labels.match,
        }}
      />
      <MultiSelectField
        {...shared}
        label={labels.names.sectors}
        icon={<LayersIcon />}
        groups={[{ options: options.sectors }]}
        selected={picks.sector}
        onSelectedChange={(values) => {
          update({ sector: validValues(values, sectorSchema) });
        }}
        match={{
          value: picks.sectorMatch ?? 'any',
          onValueChange: (sectorMatch) => {
            update({ sectorMatch });
          },
          labels: labels.match,
        }}
      />
      <MultiSelectField
        {...shared}
        label={labels.names.categories}
        icon={<ShapesIcon />}
        groups={[{ options: options.categories }]}
        selected={picks.category}
        onSelectedChange={(values) => {
          update({ category: validValues(values, tenderCategorySchema) });
        }}
      />
      <MultiSelectField
        {...shared}
        label={labels.names.sources}
        icon={<LandmarkIcon />}
        groups={[{ options: options.sources }]}
        selected={picks.source}
        onSelectedChange={(values) => {
          update({ source: validValues(values, noticeSourceSchema) });
        }}
      />
      {fixed.has('status') ? null : (
        <MultiSelectField
          {...shared}
          label={labels.names.statuses}
          icon={<ActivityIcon />}
          groups={options.statuses}
          selected={picks.status}
          onSelectedChange={(values) => {
            update({ status: validValues(values, tenderStatusSchema) });
          }}
        />
      )}
      <AuthorityField
        label={labels.names.authorities}
        placeholder={shared.placeholder}
        icon={<Building2Icon />}
        pickerLabels={shared.labels}
        labels={labels.authorities}
        selected={picks.authority}
        onSelectedChange={(authority) => {
          update({ authority });
        }}
        formatCount={shared.formatCount}
      />
      {fixed.has('eligibility') ? null : (
        <div className="flex min-w-0 flex-col gap-2">
          <Label id={`${id}-eligibility`}>{labels.names.eligibility}</Label>
          <RadioGroup
            aria-labelledby={`${id}-eligibility`}
            value={picks.eligibility ?? 'any'}
            onValueChange={(value) => {
              update({ eligibility: validValues([value], tenderEligibilitySchema)[0] });
            }}
            className="border-input bg-background flex min-h-10 flex-wrap items-center gap-x-5 gap-y-2 rounded-md border px-3 py-2 shadow-xs max-sm:min-h-11"
          >
            {(['any', ...TENDER_ELIGIBILITIES] as const).map((value) => (
              <div key={value} className="flex items-center gap-2">
                <RadioGroupItem id={`${id}-eligibility-${value}`} value={value} />
                <Label htmlFor={`${id}-eligibility-${value}`} className="font-normal">
                  {labels.eligibilities[value]}
                </Label>
              </div>
            ))}
          </RadioGroup>
        </div>
      )}
      <div className="flex min-w-0 flex-col gap-2">
        <Label id={`${id}-radar`}>{labels.names.radar}</Label>
        <RadioGroup
          aria-labelledby={`${id}-radar`}
          value={picks.radar ?? 'any'}
          onValueChange={(value) => {
            update({ radar: validValues([value], radarLevelFilterSchema)[0] });
          }}
          className="border-input bg-background flex min-h-10 flex-wrap items-center gap-x-5 gap-y-2 rounded-md border px-3 py-2 shadow-xs max-sm:min-h-11"
        >
          {(['any', ...RADAR_LEVEL_FILTERS] as const).map((value) => (
            <div key={value} className="flex items-center gap-2">
              <RadioGroupItem id={`${id}-radar-${value}`} value={value} />
              <Label htmlFor={`${id}-radar-${value}`} className="font-normal">
                {labels.radarLevels[value]}
              </Label>
            </div>
          ))}
        </RadioGroup>
      </div>
      {date('modifiedFrom')}
      {date('publishedFrom')}
      {date('publishedTo')}
      <MultiSelectField
        {...shared}
        label={labels.names.languages}
        icon={<LanguagesIcon />}
        groups={[{ options: options.languages }]}
        selected={picks.language}
        onSelectedChange={(language) => {
          update({ language });
        }}
      />
      <BudgetField
        id={`${id}-budget`}
        label={labels.names.budget}
        labels={labels.budget}
        min={picks.budgetMin}
        max={picks.budgetMax}
        onChange={update}
      />
    </div>
  );
}
