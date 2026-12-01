import 'server-only';

import type { TenderFacets } from '@pintell/contracts';
import { getMessages, type Locale } from '@pintell/i18n';
import { getTranslations } from 'next-intl/server';

import type { AdvancedFilterLabels } from '@/components/tenders/advanced-filters';
import type { FocusCountry } from '@/components/tenders/focus-flags';
import { formatMoney, formatNumber } from '@/lib/format/numbers';
import { upstreamLabel } from '@/lib/i18n/upstream';

import type { PROJECT_STATUSES } from './advanced-form';
import { BUDGET_TOP, budgetAt } from './budget-scale';

/** Every label of the advanced-filters panel, translated on the server. */
export async function advancedFilterLabels(locale: Locale): Promise<AdvancedFilterLabels> {
  const t = await getTranslations({ locale, namespace: 'webTenders' });
  // Plain vocabularies are passed whole; only messages with arguments go through `t`.
  const advanced = getMessages(locale).webTenders.advanced;
  const top = formatMoney({ amount: budgetAt(BUDGET_TOP), currency: 'USD' }, locale);
  return {
    toggle: t('advanced.toggle'),
    hide: t('advanced.hide'),
    more: t('advanced.more'),
    deadlineFrom: t('advanced.deadlineFrom'),
    deadlineTo: t('advanced.deadlineTo'),
    projectId: t('advanced.projectId'),
    projectIdHint: t('advanced.projectIdHint'),
    hasDocuments: t('advanced.hasDocuments'),
    hasDeadline: t('projectFilters.hasDeadline'),
    apply: t('advanced.apply'),
    reset: t('advanced.reset'),
    errors: {
      range: t('advanced.invalidRange'),
      project: t('advanced.invalidProject'),
      amount: t('projectFilters.invalidAmount'),
    },
    fields: {
      names: advanced.fields,
      picker: advanced.picker,
      match: advanced.match,
      groups: { regions: advanced.groups.regions, countries: advanced.groups.countries },
      eligibilities: advanced.eligibilities,
      radarLevels: advanced.radarLevels,
      budget: {
        min: advanced.budget.min,
        max: advanced.budget.max,
        top: t('advanced.budget.over', { amount: top }),
        hint: advanced.budget.hint,
      },
      authorities: advanced.authorities,
    },
    project: {
      title: t('projectFilters.title'),
      teamLead: t('projectFilters.teamLead'),
      teamLeadHint: t('projectFilters.teamLeadHint'),
      agency: t('projectFilters.agency'),
      status: t('projectFilters.status'),
      statusAny: t('projectFilters.statusAny'),
      statuses: {
        Active: upstreamLabel(locale, 'status', 'Active'),
        Pipeline: upstreamLabel(locale, 'status', 'Pipeline'),
        Closed: upstreamLabel(locale, 'status', 'Closed'),
        Dropped: upstreamLabel(locale, 'status', 'Dropped'),
      } satisfies Record<(typeof PROJECT_STATUSES)[number], string>,
      amountMin: t('projectFilters.amountMin'),
      amountMax: t('projectFilters.amountMax'),
      hasProject: t('projectFilters.hasProject'),
    },
  };
}

/** The focus region's countries for the flag strip, counted under the current filters. */
export async function focusCountries(
  facets: TenderFacets | null,
  locale: Locale,
): Promise<FocusCountry[]> {
  const t = await getTranslations({ locale, namespace: 'webTenders.feed' });
  const group = facets?.countryGroups[0];
  return (group?.countries ?? []).map((country) => {
    const label = upstreamLabel(locale, 'country', country.value);
    return {
      value: country.value,
      label,
      iso2: country.iso2,
      count: country.count,
      countText: formatNumber(country.count, locale),
      hint: t('flagCount', { country: label, count: country.count }),
    };
  });
}
